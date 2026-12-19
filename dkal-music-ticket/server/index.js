// Backend REST API (Express + SQL Server .\SQLEXPRESS)
// Hỗ trợ: Auth/RBAC 3 vai trò, Chi tiết sự kiện, Giữ chỗ 10 phút, Thanh toán & Vé QR, Admin CRUD, Check-in QR & Xuất CSV/Excel
import express from 'express';
import cors from 'cors';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import sql from 'mssql/msnodesqlv8.js';
import {
  enrichEventDetails,
  filterAndSortEvents,
  normalizeText,
  paginateEvents,
} from './eventHelpers.js';
import { setupSwagger } from './swagger.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const UPLOAD_DIR = path.join(__dirname, 'uploads');
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

const config = {
  connectionString:
    'Driver={ODBC Driver 18 for SQL Server};Server=.\\SQLEXPRESS;Database=DKAL_MusicTicket;Trusted_Connection=Yes;TrustServerCertificate=Yes;',
};

const TOKEN_SECRET = 'dkal-music-ticket-secret-2026';
const app = express();
app.use(cors());
app.use(express.json({ limit: '10mb' }));
app.use('/uploads', express.static(UPLOAD_DIR));
setupSwagger(app);

let poolPromise;
const getPool = () => (poolPromise ??= sql.connect(config));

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

// Tự động giải phóng vé hết hạn giữ chỗ 10 phút
async function releaseExpiredOrders(pool) {
  const expired = (
    await pool.request().query(`
      SELECT OrderId FROM Orders
      WHERE Status = N'PENDING' AND HoldExpiresAt < SYSDATETIME()
    `)
  ).recordset;

  for (const ord of expired) {
    const items = (
      await pool
        .request()
        .input('oid', sql.NVarChar, ord.OrderId)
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
      .input('oid', sql.NVarChar, ord.OrderId)
      .query("UPDATE Orders SET Status = N'EXPIRED' WHERE OrderId = @oid");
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

app.get('/api/regions', async (req, res) => {
  try {
    const r = await (await getPool()).request().query(`
      SELECT r.RegionId AS id, r.Name AS name, r.ShortName AS shortName, COUNT(e.EventId) AS [count]
      FROM Regions r LEFT JOIN Events e ON e.RegionId = r.RegionId
      GROUP BY r.RegionId, r.Name, r.ShortName
      ORDER BY [count] DESC, r.Name`);
    const q = normalizeText(req.query.q || req.query.search);
    const regions = q
      ? r.recordset.filter(
          (item) =>
            normalizeText(item.id).includes(q) ||
            normalizeText(item.name).includes(q) ||
            normalizeText(item.shortName).includes(q)
        )
      : r.recordset;
    res.json(regions);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.get('/api/regions/:id', async (req, res) => {
  try {
    const pool = await getPool();
    const r = await pool
      .request()
      .input('rid', sql.NVarChar, req.params.id.toUpperCase())
      .query(`
        SELECT r.RegionId AS id, r.Name AS name, r.ShortName AS shortName, COUNT(e.EventId) AS [count]
        FROM Regions r LEFT JOIN Events e ON e.RegionId = r.RegionId
        WHERE UPPER(r.RegionId) = @rid
        GROUP BY r.RegionId, r.Name, r.ShortName`);
    if (!r.recordset.length) return res.status(404).json({ error: 'Không tìm thấy khu vực.' });
    res.json(r.recordset[0]);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.get('/api/regions/:id/events', async (req, res) => {
  try {
    const pool = await getPool();
    const regionId = req.params.id.toUpperCase();
    const regionResult = await pool
      .request()
      .input('rid', sql.NVarChar, regionId)
      .query(`
        SELECT r.RegionId AS id, r.Name AS name, r.ShortName AS shortName, COUNT(e.EventId) AS [count]
        FROM Regions r LEFT JOIN Events e ON e.RegionId = r.RegionId
        WHERE UPPER(r.RegionId) = @rid
        GROUP BY r.RegionId, r.Name, r.ShortName`);
    if (!regionResult.recordset.length) {
      return res.status(404).json({ error: 'Không tìm thấy khu vực.' });
    }

    const allEvents = await hydrateEvents(pool);
    const filtered = filterAndSortEvents(allEvents, { ...req.query, region: regionId });
    const { items, total } = paginateEvents(filtered, req.query);
    const suggestedEvents =
      items.length === 0
        ? allEvents.filter((e) => e.regionId !== regionId && e.featured).slice(0, 4)
        : [];

    res.json({
      region: regionResult.recordset[0],
      total,
      events: items,
      suggestedEvents,
    });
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
    return enrichEventDetails({
      ...e,
      featured: !!e.featured,
      dateDisplay: formatDateVN(e.date),
      artists: artists.filter((a) => a.EventId === e.id).map((a) => a.ArtistName),
      zones: z,
    });
  });
}

app.get('/api/events/search', async (req, res) => {
  try {
    const pool = await getPool();
    const allEvents = await hydrateEvents(pool);
    const filtered = filterAndSortEvents(allEvents, req.query);
    const { items, total, page, limit, totalPages } = paginateEvents(filtered, {
      ...req.query,
      limit: req.query.limit ?? 10,
      page: req.query.page ?? 1,
    });
    res.json({
      total,
      page,
      limit,
      totalPages,
      filters: {
        q: req.query.q || req.query.search || req.query.keyword || null,
        region: req.query.region || req.query.regionId || 'ALL',
        category: req.query.category || req.query.categoryId || 'ALL',
        artist: req.query.artist || null,
        minPrice: req.query.minPrice ? Number(req.query.minPrice) : null,
        maxPrice: req.query.maxPrice ? Number(req.query.maxPrice) : null,
        dateFrom: req.query.dateFrom || null,
        dateTo: req.query.dateTo || null,
        status: req.query.status || null,
        featured: req.query.featured ?? null,
        sort: req.query.sort || 'date_asc',
      },
      events: items,
    });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.get('/api/events', async (req, res) => {
  try {
    const pool = await getPool();
    const allEvents = await hydrateEvents(pool);
    const filtered = filterAndSortEvents(allEvents, req.query);
    const { items, total, page, limit, totalPages } = paginateEvents(filtered, req.query);
    res.setHeader('X-Total-Count', String(total));
    if (req.query.includeMeta === 'true') {
      return res.json({ total, page, limit, totalPages, data: items });
    }
    res.json(items);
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
app.post('/api/orders/hold', authMiddleware, async (req, res) => {
  try {
    const { eventId, zoneId, quantity } = req.body;
    const qty = Math.max(1, Math.min(10, Number(quantity) || 1));
    const pool = await getPool();
    await releaseExpiredOrders(pool);

    const zRes = await pool
      .request()
      .input('zid', sql.Int, zoneId)
      .input('eid', sql.NVarChar, eventId)
      .query('SELECT ZoneId, Code, Name, Price, Remaining FROM Zones WHERE ZoneId = @zid AND EventId = @eid');

    if (!zRes.recordset.length) return res.status(404).json({ error: 'Không tìm thấy hạng vé.' });
    const zone = zRes.recordset[0];
    if (zone.Remaining < qty) {
      return res.status(400).json({ error: `Khu vực ${zone.Name} chỉ còn ${zone.Remaining} vé.` });
    }

    // Trừ tạm số vé giữ chỗ 10 phút
    await pool
      .request()
      .input('zid', sql.Int, zoneId)
      .input('qty', sql.Int, qty)
      .query('UPDATE Zones SET Remaining = Remaining - @qty WHERE ZoneId = @zid');

    const orderId = `ORD-${Date.now().toString().slice(-8)}`;
    const totalAmount = zone.Price * qty;
    const holdExpiresAtClient = new Date(Date.now() + 10 * 60 * 1000); // +10 phút cho đồng hồ frontend

    await pool
      .request()
      .input('oid', sql.NVarChar, orderId)
      .input('uid', sql.Int, req.user.userId)
      .input('eid', sql.NVarChar, eventId)
      .input('total', sql.Int, totalAmount)
      .query(`
        INSERT INTO Orders (OrderId, UserId, EventId, TotalAmount, Status, HoldExpiresAt)
        VALUES (@oid, @uid, @eid, @total, N'PENDING', DATEADD(MINUTE, 10, SYSDATETIME()))
      `);

    await pool
      .request()
      .input('oid', sql.NVarChar, orderId)
      .input('zid', sql.Int, zoneId)
      .input('qty', sql.Int, qty)
      .input('price', sql.Int, zone.Price)
      .query(`
        INSERT INTO OrderItems (OrderId, ZoneId, Quantity, UnitPrice)
        VALUES (@oid, @zid, @qty, @price)
      `);

    res.json({
      orderId,
      eventId,
      zone: {
        zoneId: zone.ZoneId,
        code: zone.Code,
        name: zone.Name,
        price: zone.Price,
        remaining: zone.Remaining - qty,
      },
      quantity: qty,
      totalAmount,
      status: 'PENDING',
      holdExpiresAt: holdExpiresAtClient.toISOString(),
    });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.post('/api/orders/:id/pay', authMiddleware, async (req, res) => {
  try {
    const { paymentMethod } = req.body;
    const provider = paymentMethod === 'MOMO' ? 'MOMO' : 'VNPAY';
    const pool = await getPool();
    await releaseExpiredOrders(pool);

    const oRes = await pool
      .request()
      .input('oid', sql.NVarChar, req.params.id)
      .input('uid', sql.Int, req.user.userId)
      .query('SELECT * FROM Orders WHERE OrderId = @oid AND UserId = @uid');

    if (!oRes.recordset.length) return res.status(404).json({ error: 'Không tìm thấy đơn hàng.' });
    const order = oRes.recordset[0];
    if (order.Status === 'EXPIRED') {
      return res.status(400).json({ error: 'Đơn giữ chỗ 10 phút đã hết hạn. Vui lòng đặt lại.' });
    }
    if (order.Status === 'PAID') {
      return res.status(400).json({ error: 'Đơn hàng này đã được thanh toán.' });
    }

    await pool
      .request()
      .input('oid', sql.NVarChar, order.OrderId)
      .input('pm', sql.NVarChar, provider)
      .query("UPDATE Orders SET Status = N'PAID', PaymentMethod = @pm, PaidAt = SYSDATETIME() WHERE OrderId = @oid");

    const txRef = `${provider}${Date.now()}`;
    await pool
      .request()
      .input('oid', sql.NVarChar, order.OrderId)
      .input('prov', sql.NVarChar, provider)
      .input('ref', sql.NVarChar, txRef)
      .input('amt', sql.Int, order.TotalAmount)
      .query(`
        INSERT INTO Payments (OrderId, Provider, TransactionRef, Amount, Status)
        VALUES (@oid, @prov, @ref, @amt, N'SUCCESS')
      `);

    // Sinh vé điện tử QR cho từng vé trong OrderItems
    const items = (
      await pool
        .request()
        .input('oid', sql.NVarChar, order.OrderId)
        .query('SELECT ZoneId, Quantity FROM OrderItems WHERE OrderId = @oid')
    ).recordset;

    const createdTickets = [];
    for (const it of items) {
      for (let i = 0; i < it.Quantity; i++) {
        const rand = crypto.randomBytes(3).toString('hex').toUpperCase();
        const code = `DKAL-${order.EventId.replace('-', '')}-${rand}`;
        await pool
          .request()
          .input('code', sql.NVarChar, code)
          .input('oid', sql.NVarChar, order.OrderId)
          .input('uid', sql.Int, req.user.userId)
          .input('eid', sql.NVarChar, order.EventId)
          .input('zid', sql.Int, it.ZoneId)
          .query(`
            INSERT INTO Tickets (TicketCode, OrderId, UserId, EventId, ZoneId, Status)
            VALUES (@code, @oid, @uid, @eid, @zid, N'VALID')
          `);
        createdTickets.push(code);
      }
    }

    res.json({ ok: true, orderId: order.OrderId, transactionRef: txRef, tickets: createdTickets });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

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

const PORT = 5000;
app.listen(PORT, () =>
  console.log(`DKAL API dang chay tai http://localhost:${PORT} (Swagger: http://localhost:${PORT}/api-docs)`)
);
