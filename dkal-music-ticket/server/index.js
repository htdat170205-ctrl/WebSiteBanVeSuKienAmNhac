// Backend REST API (Express) ket noi SQL Server .\SQLEXPRESS bang Windows Authentication
import express from 'express';
import cors from 'cors';
import sql from 'mssql/msnodesqlv8.js';

const config = {
  connectionString:
    'Driver={ODBC Driver 18 for SQL Server};Server=.\\SQLEXPRESS;Database=DKAL_MusicTicket;Trusted_Connection=Yes;TrustServerCertificate=Yes;',
};

const app = express();
app.use(cors());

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
app.listen(PORT, () => console.log(`API chay tai http://localhost:${PORT}  (thu /api/health)`));
