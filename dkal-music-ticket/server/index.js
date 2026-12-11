// Backend REST API (Express) ket noi SQL Server .\SQLEXPRESS bang Windows Authentication
import express from 'express';
import cors from 'cors';
import sql from 'mssql/msnodesqlv8.js';
import {
  hashPassword,
  verifyPassword,
  signJwt,
  authenticateToken,
  authorizeRoles,
  getRedirectPath,
} from './auth.js';

const config = {
  connectionString:
    'Driver={ODBC Driver 18 for SQL Server};Server=.\\SQLEXPRESS;Database=DKAL_MusicTicket;Trusted_Connection=Yes;TrustServerCertificate=Yes;',
};

const app = express();
app.use(cors());
app.use(express.json());

let poolPromise;
const getPool = () => (poolPromise ??= sql.connect(config));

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
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.get('/api/categories', async (_req, res) => {
  try {
    const r = await (await getPool()).request().query('SELECT CategoryId AS id, Name AS name FROM Categories');
    res.json(r.recordset);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.get('/api/events', async (_req, res) => {
  try {
    const pool = await getPool();
    const ev = (await pool.request().query(`
      SELECT e.EventId AS id, e.Title AS title, e.RegionId AS regionId, r.Name AS regionName,
             e.Venue AS venue, e.EventDate AS date, e.CategoryId AS category, c.Name AS categoryName,
             e.Status AS status, e.StatusLabel AS statusLabel, e.Featured AS featured, e.ImageUrl AS image
      FROM Events e JOIN Regions r ON r.RegionId = e.RegionId JOIN Categories c ON c.CategoryId = e.CategoryId
      ORDER BY e.EventDate`)).recordset;
    const artists = (await pool.request().query('SELECT EventId, ArtistName FROM EventArtists ORDER BY Id')).recordset;
    const zones = (await pool.request().query(
      'SELECT EventId, Code AS code, Name AS name, Price AS price, Remaining AS remaining, Color AS color FROM Zones ORDER BY ZoneId')).recordset;

    const fmt = (d) => {
      const dt = new Date(d);
      const p = (n) => String(n).padStart(2, '0');
      return `${p(dt.getUTCDate())} Tháng ${p(dt.getUTCMonth() + 1)}, ${dt.getUTCFullYear()} • ${p(dt.getUTCHours())}:${p(dt.getUTCMinutes())}`;
    };
    res.json(ev.map((e) => {
      const z = zones.filter((x) => x.EventId === e.id).map(({ EventId, ...rest }) => rest);
      const prices = z.map((x) => x.price);
      return {
        ...e,
        featured: !!e.featured,
        dateDisplay: fmt(e.date),
        artists: artists.filter((a) => a.EventId === e.id).map((a) => a.ArtistName),
        zones: z,
        minPrice: Math.min(...prices),
        maxPrice: Math.max(...prices),
      };
    }));
  } catch (e) { res.status(500).json({ error: e.message }); }
});

const PORT = 5000;

// In-memory fallback store khi chưa kết nối SQL Server
const memoryUsers = [
  { id: 1, fullName: 'Nguyễn Văn User', email: 'user@dkal.vn', passwordHash: hashPassword('123456'), role: 'User', authProvider: 'local' },
  { id: 2, fullName: 'Trần Organizer', email: 'organizer@dkal.vn', passwordHash: hashPassword('123456'), role: 'Organizer', authProvider: 'local' },
  { id: 3, fullName: 'Nguyễn Đăng Khoa (Admin)', email: 'admin@dkal.vn', passwordHash: hashPassword('123456'), role: 'Admin', authProvider: 'local' },
];

async function tryGetPool() {
  try {
    return await getPool();
  } catch {
    poolPromise = undefined;
    return null;
  }
}

// AC-1: Đăng ký tài khoản với mật khẩu băm bảo mật và vai trò mặc định User
app.post('/api/auth/register', async (req, res) => {
  const { fullName, email, password } = req.body || {};
  if (!fullName || !email || !password || password.length < 6) {
    return res.status(400).json({ error: 'Vui lòng nhập đầy đủ họ tên, email và mật khẩu (>= 6 ký tự).' });
  }
  const normalizedEmail = email.trim().toLowerCase();
  const passwordHash = hashPassword(password);
  const role = 'User';

  const pool = await tryGetPool();
  if (pool) {
    try {
      const existing = await pool.request()
        .input('email', sql.NVarChar(150), normalizedEmail)
        .query('SELECT UserId FROM Users WHERE Email = @email');
      if (existing.recordset.length > 0) {
        return res.status(409).json({ error: 'Email đã được đăng ký.' });
      }
      const inserted = await pool.request()
        .input('fullName', sql.NVarChar(120), fullName.trim())
        .input('email', sql.NVarChar(150), normalizedEmail)
        .input('passwordHash', sql.NVarChar(255), passwordHash)
        .input('role', sql.NVarChar(20), role)
        .query(`
          INSERT INTO Users (FullName, Email, PasswordHash, Role, AuthProvider)
          OUTPUT INSERTED.UserId AS id, INSERTED.FullName AS fullName, INSERTED.Email AS email, INSERTED.Role AS role
          VALUES (@fullName, @email, @passwordHash, @role, 'local')
        `);
      const user = inserted.recordset[0];
      const token = signJwt({ id: user.id, email: user.email, role: user.role, fullName: user.fullName });
      return res.status(201).json({ user, token, redirectTo: getRedirectPath(user.role) });
    } catch (e) {
      return res.status(500).json({ error: e.message });
    }
  }

  if (memoryUsers.some((u) => u.email === normalizedEmail)) {
    return res.status(409).json({ error: 'Email đã được đăng ký.' });
  }
  const newUser = {
    id: memoryUsers.length + 1,
    fullName: fullName.trim(),
    email: normalizedEmail,
    passwordHash,
    role,
    authProvider: 'local',
  };
  memoryUsers.push(newUser);
  const user = { id: newUser.id, fullName: newUser.fullName, email: newUser.email, role: newUser.role };
  const token = signJwt(user);
  return res.status(201).json({ user, token, redirectTo: getRedirectPath(user.role) });
});

// AC-2: Đăng nhập email & mật khẩu, cấp JWT token và điều hướng theo quyền
app.post('/api/auth/login', async (req, res) => {
  const { email, password } = req.body || {};
  if (!email || !password) {
    return res.status(400).json({ error: 'Vui lòng nhập email và mật khẩu.' });
  }
  const normalizedEmail = email.trim().toLowerCase();

  const pool = await tryGetPool();
  let found = null;
  if (pool) {
    try {
      const r = await pool.request()
        .input('email', sql.NVarChar(150), normalizedEmail)
        .query('SELECT UserId AS id, FullName AS fullName, Email AS email, PasswordHash AS passwordHash, Role AS role FROM Users WHERE Email = @email');
      found = r.recordset[0] || null;
    } catch (e) {
      return res.status(500).json({ error: e.message });
    }
  } else {
    found = memoryUsers.find((u) => u.email === normalizedEmail) || null;
  }

  if (!found || !verifyPassword(password, found.passwordHash)) {
    return res.status(401).json({ error: 'Email hoặc mật khẩu không chính xác.' });
  }

  const user = { id: found.id, fullName: found.fullName, email: found.email, role: found.role };
  const token = signJwt(user);
  return res.json({ user, token, redirectTo: getRedirectPath(user.role) });
});

// Đăng nhập OAuth (Google)
app.post('/api/auth/oauth', async (req, res) => {
  const { email, fullName, provider = 'google' } = req.body || {};
  if (!email) {
    return res.status(400).json({ error: 'Thiếu thông tin email từ OAuth.' });
  }
  const normalizedEmail = email.trim().toLowerCase();
  let found = memoryUsers.find((u) => u.email === normalizedEmail);
  if (!found) {
    found = {
      id: memoryUsers.length + 1,
      fullName: fullName || normalizedEmail.split('@')[0],
      email: normalizedEmail,
      passwordHash: null,
      role: 'User',
      authProvider: provider,
    };
    memoryUsers.push(found);
  }
  const user = { id: found.id, fullName: found.fullName, email: found.email, role: found.role };
  const token = signJwt(user);
  return res.json({ user, token, redirectTo: getRedirectPath(user.role) });
});

// Lấy thông tin người dùng hiện tại từ JWT
app.get('/api/auth/me', authenticateToken, (req, res) => {
  res.json({ user: req.user });
});

// Route phân quyền Organizer / Admin
app.get('/api/organizer/events', authenticateToken, authorizeRoles('Organizer', 'Admin'), (req, res) => {
  res.json({ message: `Xin chào ${req.user.fullName} (${req.user.role})`, scope: 'organizer' });
});

// Route phân quyền Admin
app.get('/api/admin/users', authenticateToken, authorizeRoles('Admin'), (_req, res) => {
  const safeUsers = memoryUsers.map(({ passwordHash, ...rest }) => rest);
  res.json({ users: safeUsers });
});

app.listen(PORT, () => console.log(`API chay tai http://localhost:${PORT}  (thu /api/health)`));
