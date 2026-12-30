// Backend REST API (Express + SQL Server .\SQLEXPRESS)
// Hỗ trợ: Auth/RBAC 3 vai trò, Chi tiết sự kiện, Giữ chỗ 10 phút, Thanh toán & Vé QR, Admin CRUD, Check-in QR & Xuất CSV/Excel
import express from 'express';
import cors from 'cors';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import sql from 'mssql/msnodesqlv8.js';
import { answerChatbotQuestion, CHATBOT_QUICK_SUGGESTIONS } from './chatbotService.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const UPLOAD_DIR = path.join(__dirname, 'uploads');
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

const makeConnStr = (serverName) =>
  `Driver={ODBC Driver 18 for SQL Server};Server=${serverName};Database=DKAL_MusicTicket;Trusted_Connection=Yes;TrustServerCertificate=Yes;`;

const TOKEN_SECRET = 'dkal-music-ticket-secret-2026';
const WEBHOOK_SECRET = process.env.WEBHOOK_SECRET || 'dkal-sandbox-webhook-secret-2026';
const app = express();
app.use(cors());
app.use(express.json({ limit: '10mb' }));
app.use('/uploads', express.static(UPLOAD_DIR));

let poolPromise;
async function connectWithFallback() {
  const candidates = process.env.DB_SERVER
    ? [process.env.DB_SERVER]
    : ['.', '.\\SQLEXPRESS'];
  let lastErr;
  for (const srv of candidates) {
    try {
      const pool = await new sql.ConnectionPool({ connectionString: makeConnStr(srv) }).connect();
      return pool;
    } catch (err) {
      lastErr = err;
    }
  }
  throw lastErr;
}
const getPool = () => (poolPromise ??= connectWithFallback());

// Tạo & xác thực token (HMAC-SHA256 dạng JWT gọn nhẹ bằng crypto có sẵn của Node)
function signToken(payload) {
  const data = Buffer.from(JSON.stringify({ ...payload, iat: Date.now() })).toString('base64url');
  const sig = crypto.createHmac('sha256', TOKEN_SECRET).update(data).digest('base64url');
  return `${data}.${sig}`;
}

function verifyToken(token) {
  if (!token || !token.includes('.')) return null;
  const [data, sig] = token.split('.');
  const expected = crypto.createHmac('sha256', TOKEN_SECRET).update(data).digest('base64url');
  if (sig !== expected) return null;
  try {
    return JSON.parse(Buffer.from(data, 'base64url').toString('utf8'));
  } catch {
    return null;
  }
}

function authMiddleware(req, res, next) {
  const auth = req.headers.authorization || '';
  const token = auth.startsWith('Bearer ') ? auth.slice(7) : null;
  const user = verifyToken(token);
  if (!user) return res.status(401).json({ error: 'Vui lòng đăng nhập để tiếp tục.' });
  req.user = user;
  next();
}

function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return res.status(403).json({ error: 'Bạn không có quyền thực hiện chức năng này.' });
    }
    next();
  };
}

const formatDateVN = (d) => {
  const dt = new Date(d);
  const p = (n) => String(n).padStart(2, '0');
  return `${p(dt.getDate())} Tháng ${p(dt.getMonth() + 1)}, ${dt.getFullYear()} • ${p(dt.getHours())}:${p(dt.getMinutes())}`;
};

// Tự động giải phóng vé hết hạn giữ chỗ 10 phút (atomic transaction chống hoàn vé trùng)
async function releaseExpiredOrders(pool) {
  const hasExpired = await pool.request().query(`
    SELECT TOP 1 OrderId FROM Orders
    WHERE Status = N'PENDING' AND HoldExpiresAt < SYSDATETIME()
  `);
  if (!hasExpired.recordset.length) return [];

  const tx = new sql.Transaction(pool);
  await tx.begin();
  try {
    const expired = (
      await new sql.Request(tx).query(`
        UPDATE Orders WITH (ROWLOCK, UPDLOCK)
        SET Status = N'EXPIRED'
        OUTPUT INSERTED.OrderId
        WHERE Status = N'PENDING' AND HoldExpiresAt < SYSDATETIME()
      `)
    ).recordset;

    for (const ord of expired) {
      const items = (
        await new sql.Request(tx)
          .input('oid', sql.NVarChar, ord.OrderId)
          .query('SELECT ZoneId, Quantity FROM OrderItems WHERE OrderId = @oid')
      ).recordset;
      for (const it of items) {
        await new sql.Request(tx)
          .input('zid', sql.Int, it.ZoneId)
          .input('qty', sql.Int, it.Quantity)
          .query('UPDATE Zones SET Remaining = Remaining + @qty WHERE ZoneId = @zid');
      }
    }
    await tx.commit();
    return expired.map((x) => x.OrderId);
  } catch (err) {
    try {
      await tx.rollback();
    } catch {
      // ignore rollback error
    }
    throw err;
  }
}

// ==================== 1. HEALTH & DANH MỤC ====================
app.get('/api/health', async (_req, res) => {
  try {
    const r = await (await getPool()).request().query('SELECT DB_NAME() AS db, @@SERVERNAME AS server');
    res.json({ ok: true, ...r.recordset[0] });
  } catch (e) {
    poolPromise = undefined;
    res.status(500).json({ ok: false, error: e.message });
  }
});

app.get('/api/regions', async (_req, res) => {
  try {
    const r = await (await getPool()).request().query(`
      SELECT r.RegionId AS id, r.Name AS name, r.ShortName AS shortName, COUNT(e.EventId) AS [count]
      FROM Regions r LEFT JOIN Events e ON e.RegionId = r.RegionId
      GROUP BY r.RegionId, r.Name, r.ShortName`);
    res.json(r.recordset);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.get('/api/categories', async (_req, res) => {
  try {
    const r = await (await getPool()).request().query('SELECT CategoryId AS id, Name AS name FROM Categories');
    res.json(r.recordset);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// ==================== 2. SỰ KIỆN & CHI TIẾT SỰ KIỆN ====================
async function hydrateEvents(pool, eventId = null) {
  await releaseExpiredOrders(pool);
  const reqEv = pool.request();
  let where = '';
  if (eventId) {
    reqEv.input('eid', sql.NVarChar, eventId);
    where = 'WHERE e.EventId = @eid';
  }
  const ev = (
    await reqEv.query(`
      SELECT e.EventId AS id, e.Title AS title, e.Description AS description,
             e.RegionId AS regionId, r.Name AS regionName,
             e.Venue AS venue, e.EventDate AS date, e.CategoryId AS category, c.Name AS categoryName,
             e.Status AS status, e.StatusLabel AS statusLabel, e.Featured AS featured, e.ImageUrl AS image
      FROM Events e
      JOIN Regions r ON r.RegionId = e.RegionId
      JOIN Categories c ON c.CategoryId = e.CategoryId
      ${where}
      ORDER BY e.EventDate`)
  ).recordset;

  const artists = (await pool.request().query('SELECT EventId, ArtistName FROM EventArtists ORDER BY Id')).recordset;
  const zones = (
    await pool
      .request()
      .query(
        'SELECT ZoneId AS zoneId, EventId, Code AS code, Name AS name, Price AS price, Capacity AS capacity, Remaining AS remaining, Color AS color FROM Zones ORDER BY ZoneId'
      )
  ).recordset;

  return ev.map((e) => {
    const z = zones.filter((x) => x.EventId === e.id).map(({ EventId, ...rest }) => rest);
    const prices = z.length ? z.map((x) => x.price) : [0];
    return {
      ...e,
      featured: !!e.featured,
      dateDisplay: formatDateVN(e.date),
      artists: artists.filter((a) => a.EventId === e.id).map((a) => a.ArtistName),
      zones: z,
      minPrice: Math.min(...prices),
      maxPrice: Math.max(...prices),
    };
  });
}

app.get('/api/events', async (_req, res) => {
  try {
    const pool = await getPool();
    res.json(await hydrateEvents(pool));
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.get('/api/events/:id', async (req, res) => {
  try {
    const pool = await getPool();
    const list = await hydrateEvents(pool, req.params.id);
    if (!list.length) return res.status(404).json({ error: 'Không tìm thấy sự kiện.' });
    res.json(list[0]);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// ==================== 3. ĐĂNG KÝ, ĐĂNG NHẬP & HỒ SƠ (RBAC) ====================
app.post('/api/auth/register', async (req, res) => {
  try {
    const { fullName, email, phone, password, role, regionId } = req.body;
    if (!fullName || !email || !password) {
      return res.status(400).json({ error: 'Vui lòng nhập đầy đủ Họ tên, Email và Mật khẩu.' });
    }
    const safeRole = ['USER', 'ORGANIZER'].includes(role) ? role : 'USER';
    const pool = await getPool();
    const exists = await pool
      .request()
      .input('email', sql.NVarChar, email)
      .query('SELECT UserId FROM Users WHERE Email = @email');
    if (exists.recordset.length) {
      return res.status(409).json({ error: 'Email này đã được đăng ký.' });
    }
    const inserted = await pool
      .request()
      .input('fullName', sql.NVarChar, fullName)
      .input('email', sql.NVarChar, email)
      .input('phone', sql.NVarChar, phone || '')
      .input('pass', sql.NVarChar, password)
      .input('role', sql.NVarChar, safeRole)
      .input('regionId', sql.NVarChar, regionId || 'HCM')
      .query(`
        INSERT INTO Users (FullName, Email, Phone, PasswordHash, Role, RegionId)
        OUTPUT INSERTED.UserId, INSERTED.FullName, INSERTED.Email, INSERTED.Phone, INSERTED.Role, INSERTED.RegionId
        VALUES (@fullName, @email, @phone, @pass, @role, @regionId)
      `);
    const u = inserted.recordset[0];
    const userObj = {
      userId: u.UserId,
      fullName: u.FullName,
      email: u.Email,
      phone: u.Phone,
      role: u.Role,
      regionId: u.RegionId,
    };
    res.json({ token: signToken(userObj), user: userObj });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.post('/api/auth/login', async (req, res) => {
  try {
    const { email, password } = req.body;
    const pool = await getPool();
    const r = await pool
      .request()
      .input('email', sql.NVarChar, email || '')
      .query('SELECT UserId, FullName, Email, Phone, PasswordHash, Role, RegionId FROM Users WHERE Email = @email');
    if (!r.recordset.length || r.recordset[0].PasswordHash !== password) {
      return res.status(401).json({ error: 'Email hoặc mật khẩu không chính xác.' });
    }
    const u = r.recordset[0];
    const userObj = {
      userId: u.UserId,
      fullName: u.FullName,
      email: u.Email,
      phone: u.Phone,
      role: u.Role,
      regionId: u.RegionId,
    };
    res.json({ token: signToken(userObj), user: userObj });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.get('/api/auth/me', authMiddleware, async (req, res) => {
  try {
    const pool = await getPool();
    const r = await pool
      .request()
      .input('uid', sql.Int, req.user.userId)
      .query('SELECT UserId, FullName, Email, Phone, Role, RegionId FROM Users WHERE UserId = @uid');
    if (!r.recordset.length) return res.status(404).json({ error: 'Không tìm thấy tài khoản.' });
    const u = r.recordset[0];
    res.json({
      userId: u.UserId,
      fullName: u.FullName,
      email: u.Email,
      phone: u.Phone,
      role: u.Role,
      regionId: u.RegionId,
    });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.put('/api/auth/profile', authMiddleware, async (req, res) => {
  try {
    const { fullName, phone, regionId, newPassword } = req.body;
    const pool = await getPool();
    const q = pool
      .request()
      .input('uid', sql.Int, req.user.userId)
      .input('fullName', sql.NVarChar, fullName)
      .input('phone', sql.NVarChar, phone || '')
      .input('regionId', sql.NVarChar, regionId || 'HCM');

    if (newPassword && newPassword.trim()) {
      q.input('pass', sql.NVarChar, newPassword.trim());
      await q.query(
        'UPDATE Users SET FullName=@fullName, Phone=@phone, RegionId=@regionId, PasswordHash=@pass WHERE UserId=@uid'
      );
    } else {
      await q.query('UPDATE Users SET FullName=@fullName, Phone=@phone, RegionId=@regionId WHERE UserId=@uid');
    }
    const updated = { ...req.user, fullName, phone, regionId };
    res.json({ token: signToken(updated), user: updated });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// ==================== 4. ĐẶT VÉ, GIỮ CHỖ 10 PHÚT & THANH TOÁN QR ====================
// [DKAL-13, DKAL-23, DKAL-43] Giữ chỗ 10 phút chống race-condition bằng giao dịch SQL nguyên tử 1 round-trip
app.post('/api/orders/hold', authMiddleware, async (req, res) => {
  const { eventId, zoneId, quantity, holdSeconds } = req.body;
  const qty = Math.max(1, Math.min(10, Number(quantity) || 1));
  const holdSec = holdSeconds && Number(holdSeconds) > 0 ? Math.min(600, Number(holdSeconds)) : 600;

  try {
    const pool = await getPool();
    await releaseExpiredOrders(pool);

    const orderId = `ORD-${Date.now().toString().slice(-8)}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
    const result = await pool
      .request()
      .input('zid', sql.Int, zoneId)
      .input('eid', sql.NVarChar, eventId)
      .input('qty', sql.Int, qty)
      .input('oid', sql.NVarChar, orderId)
      .input('uid', sql.Int, req.user.userId)
      .input('holdSec', sql.Int, holdSec)
      .query(`
        SET XACT_ABORT ON;
        BEGIN TRAN;
        DECLARE @Updated TABLE (
          ZoneId INT,
          Code NVARCHAR(30),
          Name NVARCHAR(150),
          Price INT,
          Remaining INT
        );
        UPDATE Zones WITH (ROWLOCK, UPDLOCK)
        SET Remaining = Remaining - @qty
        OUTPUT INSERTED.ZoneId, INSERTED.Code, INSERTED.Name, INSERTED.Price, INSERTED.Remaining INTO @Updated
        WHERE ZoneId = @zid AND EventId = @eid AND Remaining >= @qty;

        IF EXISTS (SELECT 1 FROM @Updated)
        BEGIN
          DECLARE @unitPrice INT = (SELECT TOP 1 Price FROM @Updated);
          INSERT INTO Orders (OrderId, UserId, EventId, TotalAmount, Status, HoldExpiresAt)
          VALUES (@oid, @uid, @eid, @unitPrice * @qty, N'PENDING', DATEADD(SECOND, @holdSec, SYSDATETIME()));

          INSERT INTO OrderItems (OrderId, ZoneId, Quantity, UnitPrice)
          VALUES (@oid, @zid, @qty, @unitPrice);

          COMMIT TRAN;
          SELECT 1 AS ok, u.ZoneId, u.Code, u.Name, u.Price, u.Remaining,
                 DATEDIFF(SECOND, SYSDATETIME(), o.HoldExpiresAt) AS remainingSeconds
          FROM @Updated u
          JOIN Orders o ON o.OrderId = @oid;
        END
        ELSE
        BEGIN
          COMMIT TRAN;
          SELECT 0 AS ok, ZoneId, Name, Remaining
          FROM Zones
          WHERE ZoneId = @zid AND EventId = @eid;
        END
      `);

    const row = result.recordset[0];
    if (!row) {
      return res.status(404).json({ error: 'Không tìm thấy hạng vé.' });
    }
    if (!row.ok) {
      return res.status(400).json({
        error: `Khu vực ${row.Name} chỉ còn ${row.Remaining} vé.`,
      });
    }

    const totalAmount = row.Price * qty;
    const remainingSeconds = Math.max(0, row.remainingSeconds ?? holdSec);
    const expiresIso = new Date(Date.now() + remainingSeconds * 1000).toISOString();

    res.json({
      orderId,
      eventId,
      zone: {
        zoneId: row.ZoneId,
        code: row.Code,
        name: row.Name,
        price: row.Price,
        remaining: row.Remaining,
      },
      quantity: qty,
      totalAmount,
      status: 'PENDING',
      holdExpiresAt: expiresIso,
      expires_at: expiresIso,
      remainingSeconds,
    });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// [DKAL-47] Lấy trạng thái & thời gian hết hạn giữ chỗ từ server (đồng bộ sau khi nhấn F5)
app.get('/api/orders/:id', authMiddleware, async (req, res) => {
  try {
    const pool = await getPool();
    await releaseExpiredOrders(pool);

    const oRes = await pool
      .request()
      .input('oid', sql.NVarChar, req.params.id)
      .input('uid', sql.Int, req.user.userId)
      .query(`
        SELECT o.OrderId, o.EventId, o.TotalAmount, o.Status, o.PaymentMethod,
               DATEDIFF(SECOND, SYSDATETIME(), o.HoldExpiresAt) AS RemainingSeconds,
               e.Title AS EventTitle,
               oi.Quantity, z.ZoneId, z.Code AS ZoneCode, z.Name AS ZoneName, z.Price AS ZonePrice, z.Remaining AS ZoneRemaining
        FROM Orders o
        JOIN Events e ON e.EventId = o.EventId
        JOIN OrderItems oi ON oi.OrderId = o.OrderId
        JOIN Zones z ON z.ZoneId = oi.ZoneId
        WHERE o.OrderId = @oid AND o.UserId = @uid
      `);

    if (!oRes.recordset.length) {
      return res.status(404).json({ error: 'Không tìm thấy đơn hàng.' });
    }
    const row = oRes.recordset[0];
    const remainingSeconds = row.Status === 'PENDING' ? Math.max(0, row.RemainingSeconds) : 0;
    const expiresIso = new Date(Date.now() + remainingSeconds * 1000).toISOString();

    res.json({
      orderId: row.OrderId,
      eventId: row.EventId,
      eventTitle: row.EventTitle,
      status: row.Status,
      paymentMethod: row.PaymentMethod,
      totalAmount: row.TotalAmount,
      quantity: row.Quantity,
      zone: {
        zoneId: row.ZoneId,
        code: row.ZoneCode,
        name: row.ZoneName,
        price: row.ZonePrice,
        remaining: row.ZoneRemaining,
      },
      holdExpiresAt: expiresIso,
      expires_at: expiresIso,
      remainingSeconds,
    });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// Helper dùng chung cho cả /api/orders/:id/pay và Webhook VNPay/MoMo Sandbox ([DKAL-14, DKAL-23])
async function completeOrderPayment({ pool, orderId, userId = null, provider, transactionRef, isWebhook = false }) {
  await releaseExpiredOrders(pool);
  const tx = new sql.Transaction(pool);
  await tx.begin();
  try {
    const reqOrder = new sql.Request(tx).input('oid', sql.NVarChar, orderId);
    let where = 'OrderId = @oid';
    if (!isWebhook && userId != null) {
      reqOrder.input('uid', sql.Int, userId);
      where += ' AND UserId = @uid';
    }
    const oRes = await reqOrder.query(`SELECT * FROM Orders WITH (ROWLOCK, UPDLOCK) WHERE ${where}`);
    if (!oRes.recordset.length) {
      await tx.rollback();
      return { status: 404, body: { error: 'Không tìm thấy đơn hàng.' } };
    }
    const order = oRes.recordset[0];

    if (order.Status === 'EXPIRED') {
      await tx.rollback();
      return { status: 400, body: { error: 'Đơn giữ chỗ 10 phút đã hết hạn. Vui lòng đặt lại.' } };
    }
    if (order.Status === 'CANCELLED') {
      await tx.rollback();
      return { status: 400, body: { error: 'Đơn hàng này đã bị hủy.' } };
    }
    if (order.Status === 'PAID') {
      const existingTickets = (
        await new sql.Request(tx)
          .input('oid', sql.NVarChar, order.OrderId)
          .query('SELECT TicketCode FROM Tickets WHERE OrderId = @oid')
      ).recordset.map((t) => t.TicketCode);
      await tx.rollback();
      if (isWebhook) {
        return {
          status: 200,
          body: { ok: true, idempotent: true, orderId: order.OrderId, tickets: existingTickets },
        };
      }
      return { status: 400, body: { error: 'Đơn hàng này đã được thanh toán.' } };
    }

    await new sql.Request(tx)
      .input('oid', sql.NVarChar, order.OrderId)
      .input('pm', sql.NVarChar, provider)
      .query("UPDATE Orders SET Status = N'PAID', PaymentMethod = @pm, PaidAt = SYSDATETIME() WHERE OrderId = @oid");

    const txRef = transactionRef || `${provider}${Date.now()}`;
    await new sql.Request(tx)
      .input('oid', sql.NVarChar, order.OrderId)
      .input('prov', sql.NVarChar, provider)
      .input('ref', sql.NVarChar, txRef)
      .input('amt', sql.Int, order.TotalAmount)
      .query(`
        INSERT INTO Payments (OrderId, Provider, TransactionRef, Amount, Status)
        VALUES (@oid, @prov, @ref, @amt, N'SUCCESS')
      `);

    const items = (
      await new sql.Request(tx)
        .input('oid', sql.NVarChar, order.OrderId)
        .query(`
          SELECT oi.ZoneId, oi.Quantity, z.Name AS ZoneName
          FROM OrderItems oi
          JOIN Zones z ON z.ZoneId = oi.ZoneId
          WHERE oi.OrderId = @oid
        `)
    ).recordset;

    const createdTickets = [];
    for (const it of items) {
      for (let i = 0; i < it.Quantity; i++) {
        const rand = crypto.randomBytes(3).toString('hex').toUpperCase();
        const code = `DKAL-${order.EventId.replace('-', '')}-${rand}`;
        await new sql.Request(tx)
          .input('code', sql.NVarChar, code)
          .input('oid', sql.NVarChar, order.OrderId)
          .input('uid', sql.Int, order.UserId)
          .input('eid', sql.NVarChar, order.EventId)
          .input('zid', sql.Int, it.ZoneId)
          .query(`
            INSERT INTO Tickets (TicketCode, OrderId, UserId, EventId, ZoneId, Status)
            VALUES (@code, @oid, @uid, @eid, @zid, N'VALID')
          `);
        createdTickets.push(code);
      }
    }

    const metaRes = await new sql.Request(tx)
      .input('uid', sql.Int, order.UserId)
      .input('eid', sql.NVarChar, order.EventId)
      .query(`
        SELECT u.FullName, u.Email, e.Title AS EventTitle, e.Venue, e.EventDate
        FROM Users u, Events e
        WHERE u.UserId = @uid AND e.EventId = @eid
      `);

    await tx.commit();

    const meta = metaRes.recordset[0] || {};
    let emailNotification = null;
    if (meta.Email) {
      emailNotification = sendTicketConfirmationEmail({
        toEmail: meta.Email,
        customerName: meta.FullName,
        orderId: order.OrderId,
        eventTitle: meta.EventTitle,
        venue: meta.Venue,
        eventDateDisplay: meta.EventDate ? formatDateVN(meta.EventDate) : '',
        zoneName: items.map((i) => i.ZoneName).join(', '),
        paymentMethod: provider,
        transactionRef: txRef,
        totalAmount: order.TotalAmount,
        tickets: createdTickets,
      });
    }

    return {
      status: 200,
      body: {
        ok: true,
        orderId: order.OrderId,
        transactionRef: txRef,
        tickets: createdTickets,
        emailNotification,
      },
    };
  } catch (err) {
    try {
      await tx.rollback();
    } catch {
      // ignore
    }
    throw err;
  }
}

app.post('/api/orders/:id/pay', authMiddleware, async (req, res) => {
  try {
    const provider = req.body.paymentMethod === 'MOMO' ? 'MOMO' : 'VNPAY';
    const pool = await getPool();
    const result = await completeOrderPayment({
      pool,
      orderId: req.params.id,
      userId: req.user.userId,
      provider,
      isWebhook: false,
    });
    res.status(result.status).json(result.body);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// [DKAL-23, DKAL-14] Khởi tạo phiên thanh toán Sandbox VNPay / MoMo & ký HMAC
app.post('/api/payments/sandbox/create', authMiddleware, async (req, res) => {
  try {
    const { orderId, paymentMethod } = req.body;
    const provider = paymentMethod === 'MOMO' ? 'MOMO' : 'VNPAY';
    const pool = await getPool();
    const oRes = await pool
      .request()
      .input('oid', sql.NVarChar, orderId)
      .input('uid', sql.Int, req.user.userId)
      .query('SELECT OrderId, TotalAmount, Status FROM Orders WHERE OrderId = @oid AND UserId = @uid');

    if (!oRes.recordset.length) return res.status(404).json({ error: 'Không tìm thấy đơn hàng.' });
    const order = oRes.recordset[0];
    if (order.Status !== 'PENDING') {
      return res.status(400).json({ error: `Đơn hàng đang ở trạng thái ${order.Status}, không thể thanh toán.` });
    }

    const transactionRef = `${provider}-SBX-${Date.now()}`;
    const signature = crypto
      .createHmac('sha256', WEBHOOK_SECRET)
      .update(`${order.OrderId}|${provider}|${transactionRef}|${order.TotalAmount}`)
      .digest('hex');

    res.json({
      ok: true,
      orderId: order.OrderId,
      provider,
      transactionRef,
      amount: order.TotalAmount,
      signature,
      sandboxUrl: `https://sandbox.${provider.toLowerCase()}.vn/pay?orderId=${encodeURIComponent(order.OrderId)}&ref=${encodeURIComponent(transactionRef)}`,
    });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// [DKAL-23, DKAL-14] Webhook nhận kết quả thanh toán từ VNPay / MoMo Sandbox
async function handlePaymentWebhook(req, res) {
  try {
    const providerRaw = req.params.provider || req.body.provider || 'VNPAY';
    const provider = String(providerRaw).toUpperCase() === 'MOMO' ? 'MOMO' : 'VNPAY';
    const { orderId, transactionRef, amount, status = 'SUCCESS', signature } = req.body;

    if (!orderId) return res.status(400).json({ error: 'Thiếu orderId trong webhook.' });
    if (signature) {
      const expected = crypto
        .createHmac('sha256', WEBHOOK_SECRET)
        .update(`${orderId}|${provider}|${transactionRef || ''}|${amount || ''}`)
        .digest('hex');
      if (signature !== expected) {
        return res.status(401).json({ error: 'Chữ ký webhook không hợp lệ.' });
      }
    }
    if (String(status).toUpperCase() !== 'SUCCESS') {
      return res.status(400).json({ ok: false, error: 'Giao dịch thanh toán không thành công.' });
    }

    const pool = await getPool();
    const result = await completeOrderPayment({
      pool,
      orderId,
      provider,
      transactionRef,
      isWebhook: true,
    });
    res.status(result.status).json(result.body);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
}

app.post('/api/payments/webhook', handlePaymentWebhook);
app.post('/api/payments/webhook/:provider', handlePaymentWebhook);

app.post('/api/orders/:id/cancel', authMiddleware, async (req, res) => {
  try {
    const pool = await getPool();
    const oRes = await pool
      .request()
      .input('oid', sql.NVarChar, req.params.id)
      .input('uid', sql.Int, req.user.userId)
      .query("SELECT OrderId FROM Orders WHERE OrderId = @oid AND UserId = @uid AND Status = N'PENDING'");
    if (!oRes.recordset.length) return res.json({ ok: true });

    const items = (
      await pool
        .request()
        .input('oid', sql.NVarChar, req.params.id)
        .query('SELECT ZoneId, Quantity FROM OrderItems WHERE OrderId = @oid')
    ).recordset;
    for (const it of items) {
      await pool
        .request()
        .input('zid', sql.Int, it.ZoneId)
        .input('qty', sql.Int, it.Quantity)
        .query('UPDATE Zones SET Remaining = Remaining + @qty WHERE ZoneId = @zid');
    }
    await pool
      .request()
      .input('oid', sql.NVarChar, req.params.id)
      .query("UPDATE Orders SET Status = N'CANCELLED' WHERE OrderId = @oid");
    res.json({ ok: true });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.get('/api/tickets/my', authMiddleware, async (req, res) => {
  try {
    const pool = await getPool();
    const r = await pool
      .request()
      .input('uid', sql.Int, req.user.userId)
      .query(`
        SELECT t.TicketId AS ticketId, t.TicketCode AS ticketCode, t.OrderId AS orderId,
               t.Status AS status, t.IssuedAt AS issuedAt, t.CheckedInAt AS checkedInAt,
               e.EventId AS eventId, e.Title AS eventTitle, e.Venue AS venue, e.EventDate AS eventDate,
               r.Name AS regionName, z.Code AS zoneCode, z.Name AS zoneName, z.Price AS price,
               o.PaymentMethod AS paymentMethod
        FROM Tickets t
        JOIN Events e ON e.EventId = t.EventId
        JOIN Regions r ON r.RegionId = e.RegionId
        JOIN Zones z ON z.ZoneId = t.ZoneId
        JOIN Orders o ON o.OrderId = t.OrderId
        WHERE t.UserId = @uid
        ORDER BY t.TicketId DESC
      `);
    res.json(
      r.recordset.map((t) => ({
        ...t,
        eventDateDisplay: formatDateVN(t.eventDate),
        checkedInAtDisplay: t.checkedInAt ? formatDateVN(t.checkedInAt) : null,
      }))
    );
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// [DKAL-17] Lấy lịch sử đơn hàng của người dùng hiện tại (PAID / PENDING / EXPIRED / CANCELLED)
app.get('/api/orders/my', authMiddleware, async (req, res) => {
  try {
    const pool = await getPool();
    await releaseExpiredOrders(pool);
    const r = await pool
      .request()
      .input('uid', sql.Int, req.user.userId)
      .query(`
        SELECT o.OrderId AS orderId, o.TotalAmount AS totalAmount, o.Status AS status,
               o.PaymentMethod AS paymentMethod, o.CreatedAt AS createdAt, o.PaidAt AS paidAt,
               e.EventId AS eventId, e.Title AS eventTitle, reg.Name AS regionName,
               z.Code AS zoneCode, z.Name AS zoneName, oi.Quantity AS quantity, oi.UnitPrice AS unitPrice
        FROM Orders o
        JOIN Events e ON e.EventId = o.EventId
        JOIN Regions reg ON reg.RegionId = e.RegionId
        JOIN OrderItems oi ON oi.OrderId = o.OrderId
        JOIN Zones z ON z.ZoneId = oi.ZoneId
        WHERE o.UserId = @uid
        ORDER BY o.CreatedAt DESC
      `);
    res.json(
      r.recordset.map((o) => ({
        ...o,
        createdAtDisplay: formatDateVN(o.createdAt),
        paidAtDisplay: o.paidAt ? formatDateVN(o.paidAt) : null,
      }))
    );
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// ==================== 5. ADMIN & ORGANIZER DASHBOARD, UPLOAD ẢNH, CHECK-IN QR & XUẤT CSV ====================
app.post('/api/admin/upload', authMiddleware, requireRole('ADMIN', 'ORGANIZER'), (req, res) => {
  try {
    const { dataUrl, fileName } = req.body;
    const match = /^data:image\/(png|jpeg|jpg|webp|gif);base64,(.+)$/i.exec(dataUrl || '');
    if (!match) {
      return res.status(400).json({ error: 'Định dạng ảnh không hợp lệ (chỉ hỗ trợ PNG, JPG, WEBP, GIF).' });
    }
    const ext = match[1].toLowerCase() === 'jpeg' ? 'jpg' : match[1].toLowerCase();
    const base = (fileName || 'event')
      .replace(/\.[^/.]+$/, '')
      .replace(/[^a-zA-Z0-9_-]/g, '_')
      .slice(0, 40);
    const savedName = `${Date.now()}_${base || 'event'}.${ext}`;
    fs.writeFileSync(path.join(UPLOAD_DIR, savedName), Buffer.from(match[2], 'base64'));
    res.json({ ok: true, imageUrl: `http://localhost:${PORT}/uploads/${savedName}` });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.put('/api/admin/events/:id', authMiddleware, requireRole('ADMIN', 'ORGANIZER'), async (req, res) => {
  try {
    const { title, description, regionId, categoryId, venue, eventDate, status, statusLabel, imageUrl } = req.body;
    const pool = await getPool();
    await pool
      .request()
      .input('eid', sql.NVarChar, req.params.id)
      .input('title', sql.NVarChar, title)
      .input('desc', sql.NVarChar, description || '')
      .input('reg', sql.NVarChar, regionId)
      .input('cat', sql.NVarChar, categoryId)
      .input('venue', sql.NVarChar, venue)
      .input('dt', sql.DateTime2, new Date(eventDate))
      .input('st', sql.NVarChar, status || 'AVAILABLE')
      .input('stLabel', sql.NVarChar, statusLabel || 'Đang mở bán')
      .input('img', sql.NVarChar, imageUrl || '')
      .query(`
        UPDATE Events
        SET Title=@title, Description=@desc, RegionId=@reg, CategoryId=@cat,
            Venue=@venue, EventDate=@dt, Status=@st, StatusLabel=@stLabel,
            ImageUrl=CASE WHEN @img <> N'' THEN @img ELSE ImageUrl END
        WHERE EventId=@eid
      `);
    res.json({ ok: true });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.post('/api/admin/events', authMiddleware, requireRole('ADMIN', 'ORGANIZER'), async (req, res) => {
  try {
    const { title, description, regionId, categoryId, venue, eventDate, imageUrl, artists, zones } = req.body;
    if (!title || !regionId || !categoryId || !venue || !eventDate) {
      return res.status(400).json({ error: 'Vui lòng điền đầy đủ thông tin sự kiện.' });
    }
    const pool = await getPool();
    const eventId = `EVT-${Date.now().toString().slice(-4)}`;
    await pool
      .request()
      .input('eid', sql.NVarChar, eventId)
      .input('title', sql.NVarChar, title)
      .input('desc', sql.NVarChar, description || '')
      .input('reg', sql.NVarChar, regionId)
      .input('cat', sql.NVarChar, categoryId)
      .input('venue', sql.NVarChar, venue)
      .input('dt', sql.DateTime2, new Date(eventDate))
      .input('img', sql.NVarChar, imageUrl || 'https://images.unsplash.com/photo-1540039155733-5bb30b53aa14?auto=format&fit=crop&w=1000&q=80')
      .input('org', sql.Int, req.user.userId)
      .query(`
        INSERT INTO Events (EventId, Title, Description, RegionId, CategoryId, Venue, EventDate, Status, StatusLabel, Featured, ImageUrl, OrganizerId)
        VALUES (@eid, @title, @desc, @reg, @cat, @venue, @dt, N'AVAILABLE', N'Đang mở bán', 0, @img, @org)
      `);

    const artistList = (artists || 'Đang cập nhật').split(',').map((s) => s.trim()).filter(Boolean);
    for (const a of artistList) {
      await pool
        .request()
        .input('eid', sql.NVarChar, eventId)
        .input('name', sql.NVarChar, a)
        .query('INSERT INTO EventArtists (EventId, ArtistName) VALUES (@eid, @name)');
    }

    const zoneList = Array.isArray(zones) && zones.length
      ? zones
      : [
          { code: 'VIP', name: 'Khu VIP Sát Sân Khấu', price: 2000000, remaining: 50, color: '#10B981' },
          { code: 'GA', name: 'Vé Phổ Thông GA', price: 650000, remaining: 200, color: '#3B82F6' },
        ];
    for (const z of zoneList) {
      await pool
        .request()
        .input('eid', sql.NVarChar, eventId)
        .input('code', sql.NVarChar, z.code)
        .input('name', sql.NVarChar, z.name)
        .input('price', sql.Int, Number(z.price) || 500000)
        .input('cap', sql.Int, Number(z.remaining) || 100)
        .input('rem', sql.Int, Number(z.remaining) || 100)
        .input('color', sql.NVarChar, z.color || '#10B981')
        .query('INSERT INTO Zones (EventId, Code, Name, Price, Capacity, Remaining, Color) VALUES (@eid, @code, @name, @price, @cap, @rem, @color)');
    }

    res.json({ ok: true, eventId });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.delete('/api/admin/events/:id', authMiddleware, requireRole('ADMIN'), async (req, res) => {
  try {
    const pool = await getPool();
    const hasOrders = await pool
      .request()
      .input('eid', sql.NVarChar, req.params.id)
      .query('SELECT TOP 1 OrderId FROM Orders WHERE EventId = @eid');
    if (hasOrders.recordset.length) {
      return res.status(400).json({ error: 'Không thể xóa sự kiện đã có đơn đặt vé.' });
    }
    await pool.request().input('eid', sql.NVarChar, req.params.id).query('DELETE FROM Events WHERE EventId = @eid');
    res.json({ ok: true });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.post('/api/admin/checkin', authMiddleware, requireRole('ADMIN', 'ORGANIZER'), async (req, res) => {
  try {
    const code = (req.body.ticketCode || '').trim().toUpperCase();
    if (!code) return res.status(400).json({ error: 'Vui lòng nhập hoặc quét mã QR vé.' });
    const pool = await getPool();
    const r = await pool
      .request()
      .input('code', sql.NVarChar, code)
      .query(`
        SELECT t.TicketId, t.TicketCode, t.Status, t.CheckedInAt,
               u.FullName, u.Email, e.Title AS eventTitle, z.Name AS zoneName, z.Price
        FROM Tickets t
        JOIN Users u ON u.UserId = t.UserId
        JOIN Events e ON e.EventId = t.EventId
        JOIN Zones z ON z.ZoneId = t.ZoneId
        WHERE t.TicketCode = @code
      `);
    if (!r.recordset.length) {
      return res.status(404).json({ ok: false, error: `Mã vé "${code}" không tồn tại (Vé giả/sai mã).` });
    }
    const tk = r.recordset[0];
    if (tk.Status === 'CHECKED_IN') {
      return res.status(409).json({
        ok: false,
        error: `CẢNH BÁO: Vé "${code}" đã được check-in trước đó!`,
        ticket: tk,
      });
    }
    await pool
      .request()
      .input('tid', sql.Int, tk.TicketId)
      .input('uid', sql.Int, req.user.userId)
      .query("UPDATE Tickets SET Status = N'CHECKED_IN', CheckedInAt = SYSDATETIME(), CheckedInBy = @uid WHERE TicketId = @tid");

    res.json({
      ok: true,
      message: `Check-in thành công cho khách hàng ${tk.FullName}!`,
      ticket: { ...tk, Status: 'CHECKED_IN' },
    });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.get('/api/admin/stats', authMiddleware, requireRole('ADMIN', 'ORGANIZER'), async (_req, res) => {
  try {
    const pool = await getPool();
    const summary = (
      await pool.request().query(`
        SELECT
          (SELECT ISNULL(SUM(TotalAmount), 0) FROM Orders WHERE Status = N'PAID') AS totalRevenue,
          (SELECT COUNT(*) FROM Orders WHERE Status = N'PAID') AS totalOrders,
          (SELECT COUNT(*) FROM Tickets) AS totalTickets,
          (SELECT COUNT(*) FROM Tickets WHERE Status = N'CHECKED_IN') AS checkedInTickets
      `)
    ).recordset[0];

    const byRegion = (
      await pool.request().query(`
        SELECT r.RegionId AS regionId, r.Name AS regionName,
               COUNT(DISTINCT o.OrderId) AS ordersCount,
               ISNULL(SUM(o.TotalAmount), 0) AS revenue
        FROM Regions r
        LEFT JOIN Events e ON e.RegionId = r.RegionId
        LEFT JOIN Orders o ON o.EventId = e.EventId AND o.Status = N'PAID'
        GROUP BY r.RegionId, r.Name
        ORDER BY revenue DESC
      `)
    ).recordset;

    const recentTickets = (
      await pool.request().query(`
        SELECT TOP 50 t.TicketCode AS ticketCode, t.Status AS status, t.IssuedAt AS issuedAt,
               u.FullName AS customerName, u.Email AS customerEmail, u.Phone AS customerPhone,
               e.Title AS eventTitle, r.Name AS regionName, z.Name AS zoneName, z.Price AS price,
               o.PaymentMethod AS paymentMethod
        FROM Tickets t
        JOIN Users u ON u.UserId = t.UserId
        JOIN Events e ON e.EventId = t.EventId
        JOIN Regions r ON r.RegionId = e.RegionId
        JOIN Zones z ON z.ZoneId = t.ZoneId
        JOIN Orders o ON o.OrderId = t.OrderId
        ORDER BY t.TicketId DESC
      `)
    ).recordset;

    res.json({ summary, byRegion, recentTickets });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// [DKAL-50] & [DKAL-57]: Xuất danh sách vé đã bán & khách hàng ra file CSV/Excel (UTF-8 BOM)
app.get('/api/admin/export-tickets', authMiddleware, requireRole('ADMIN', 'ORGANIZER'), async (_req, res) => {
  try {
    const pool = await getPool();
    const rows = (
      await pool.request().query(`
        SELECT t.TicketCode, u.FullName, u.Email, u.Phone, e.Title AS EventTitle,
               r.Name AS RegionName, z.Name AS ZoneName, z.Price, o.PaymentMethod, t.Status, t.IssuedAt
        FROM Tickets t
        JOIN Users u ON u.UserId = t.UserId
        JOIN Events e ON e.EventId = t.EventId
        JOIN Regions r ON r.RegionId = e.RegionId
        JOIN Zones z ON z.ZoneId = t.ZoneId
        JOIN Orders o ON o.OrderId = t.OrderId
        ORDER BY t.TicketId DESC
      `)
    ).recordset;

    const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const header = [
      'Mã vé QR',
      'Khách hàng',
      'Email',
      'Số điện thoại',
      'Sự kiện âm nhạc',
      'Khu vực',
      'Hạng vé',
      'Giá vé (VNĐ)',
      'Thanh toán',
      'Trạng thái',
      'Ngày phát hành',
    ];
    const lines = [
      header.map(esc).join(','),
      ...rows.map((r) =>
        [
          r.TicketCode,
          r.FullName,
          r.Email,
          r.Phone,
          r.EventTitle,
          r.RegionName,
          r.ZoneName,
          r.Price,
          r.PaymentMethod,
          r.Status === 'CHECKED_IN' ? 'Đã Check-in' : 'Hợp lệ',
          new Date(r.IssuedAt).toLocaleString('vi-VN'),
        ]
          .map(esc)
          .join(',')
      ),
    ];

    // UTF-8 BOM để mở trực tiếp bằng Microsoft Excel không bị lỗi font tiếng Việt
    const csv = '\uFEFF' + lines.join('\r\n');
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="DKAL_BaoCao_DanhSachVe.csv"');
    res.send(csv);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// ==================== 6. CHATBOT AI SERVICE (RAG + LLM + GUARDRAILS) [DKAL-24, DKAL-15] ====================
app.get('/api/chatbot/suggestions', (_req, res) => {
  res.json({
    ok: true,
    engine: process.env.GEMINI_API_KEY ? 'RAG + Gemini LLM' : 'SQL Server RAG Engine',
    suggestions: CHATBOT_QUICK_SUGGESTIONS,
  });
});

app.post('/api/chatbot/ask', async (req, res) => {
  try {
    const { message, history = [] } = req.body || {};
    if (!message || !String(message).trim()) {
      return res.status(400).json({ error: 'Vui lòng nhập nội dung câu hỏi cho Chatbot AI.' });
    }
    const pool = await getPool();
    const liveEvents = await hydrateEvents(pool);
    const result = await answerChatbotQuestion({
      message: String(message),
      events: liveEvents,
      history: Array.isArray(history) ? history : [],
    });
    res.json(result);
  } catch (e) {
    res.status(500).json({ error: `Lỗi dịch vụ Chatbot AI: ${e.message}` });
  }
});

const PORT = 5000;
app.listen(PORT, () => console.log(`DKAL API dang chay tai http://localhost:${PORT} (thu /api/health)`));
