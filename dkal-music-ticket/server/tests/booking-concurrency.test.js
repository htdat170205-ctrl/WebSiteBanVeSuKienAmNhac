import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sql from 'mssql/msnodesqlv8.js';
import { app, getPool } from '../index.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const EMAIL_OUTBOX_DIR = path.join(__dirname, '..', 'sent-emails');

let server;
let baseUrl;
let userToken;

async function apiJson(route, options = {}) {
  const res = await fetch(`${baseUrl}${route}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(userToken ? { Authorization: `Bearer ${userToken}` } : {}),
      ...(options.headers || {}),
    },
  });
  const body = await res.json();
  return { status: res.status, body };
}

test.before(async () => {
  const pool = await getPool();
  assert.ok(pool.connected, 'SQL Server pool must be connected');

  await new Promise((resolve) => {
    server = app.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      baseUrl = `http://127.0.0.1:${addr.port}/api`;
      resolve();
    });
  });

  const login = await apiJson('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email: 'user@dkalticket.vn', password: '123456' }),
  });
  assert.equal(login.status, 200, 'Demo user login should succeed');
  userToken = login.body.token;
});

test.after(async () => {
  if (server) {
    await new Promise((resolve) => server.close(resolve));
  }
  const pool = await getPool();
  await pool.close();
});

test('[DKAL-43] Kiểm thử đặt vé đồng thời (20 request cùng lúc) chống bán trùng / âm kho', async () => {
  const pool = await getPool();
  const evtRes = await apiJson('/events/EVT-03');
  assert.equal(evtRes.status, 200);
  const pineVip = evtRes.body.zones.find((z) => z.code === 'PINE-VIP');
  assert.ok(pineVip && pineVip.remaining > 0, 'PINE-VIP zone should have remaining tickets');

  const initialRemaining = pineVip.remaining;
  const concurrency = 20;

  const responses = await Promise.all(
    Array.from({ length: concurrency }, () =>
      apiJson('/orders/hold', {
        method: 'POST',
        body: JSON.stringify({ eventId: 'EVT-03', zoneId: pineVip.zoneId, quantity: 1 }),
      })
    )
  );

  const succeeded = responses.filter((r) => r.status === 200);
  const rejected = responses.filter((r) => r.status === 400);

  assert.equal(succeeded.length, Math.min(concurrency, initialRemaining), 'Only available tickets can be held');
  assert.equal(rejected.length, concurrency - succeeded.length, 'Excess concurrent requests must be rejected');

  const afterRes = await apiJson('/events/EVT-03');
  const afterZone = afterRes.body.zones.find((z) => z.zoneId === pineVip.zoneId);
  assert.equal(afterZone.remaining, initialRemaining - succeeded.length, 'Remaining must never go negative');

  // Dọn dẹp: hủy các đơn test để hoàn vé lại kho
  for (const ok of succeeded) {
    await apiJson(`/orders/${ok.body.orderId}/cancel`, { method: 'POST' });
  }
  const restored = await pool
    .request()
    .input('zid', sql.Int, pineVip.zoneId)
    .query('SELECT Remaining FROM Zones WHERE ZoneId = @zid');
  assert.equal(restored.recordset[0].Remaining, initialRemaining);
});

test('[DKAL-47] Đồng bộ countdown expires_at từ backend API khi tải lại trang (F5)', async () => {
  const evtRes = await apiJson('/events/EVT-01');
  const gaZone = evtRes.body.zones.find((z) => z.code === 'GA-1');
  assert.ok(gaZone && gaZone.remaining >= 1);

  const hold = await apiJson('/orders/hold', {
    method: 'POST',
    body: JSON.stringify({ eventId: 'EVT-01', zoneId: gaZone.zoneId, quantity: 1 }),
  });
  assert.equal(hold.status, 200);
  assert.ok(hold.body.expires_at, 'hold response must include expires_at');

  await new Promise((r) => setTimeout(r, 1200));

  const sync = await apiJson(`/orders/${hold.body.orderId}`);
  assert.equal(sync.status, 200);
  assert.equal(sync.body.status, 'PENDING');
  assert.ok(
    sync.body.remainingSeconds <= 599 && sync.body.remainingSeconds >= 590,
    `Expected remainingSeconds < 600 after 1.2s (not reset), got ${sync.body.remainingSeconds}`
  );

  await apiJson(`/orders/${hold.body.orderId}/cancel`, { method: 'POST' });
});

test('[DKAL-13 AC-2] Tự động hủy giữ chỗ và hoàn vé về kho khi hết thời gian giữ chỗ', async () => {
  const evtRes = await apiJson('/events/EVT-01');
  const gaZone = evtRes.body.zones.find((z) => z.code === 'GA-1');
  const initialRemaining = gaZone.remaining;

  const hold = await apiJson('/orders/hold', {
    method: 'POST',
    body: JSON.stringify({ eventId: 'EVT-01', zoneId: gaZone.zoneId, quantity: 2, holdSeconds: 1 }),
  });
  assert.equal(hold.status, 200);

  await new Promise((r) => setTimeout(r, 1600));

  const sync = await apiJson(`/orders/${hold.body.orderId}`);
  assert.equal(sync.status, 200);
  assert.equal(sync.body.status, 'EXPIRED');
  assert.equal(sync.body.remainingSeconds, 0);

  const afterRes = await apiJson('/events/EVT-01');
  const afterZone = afterRes.body.zones.find((z) => z.zoneId === gaZone.zoneId);
  assert.equal(afterZone.remaining, initialRemaining, 'Expired hold must return tickets to inventory');
});

test('[DKAL-14 & DKAL-23] Webhook thanh toán Sandbox VNPay sinh mã QR duy nhất, idempotent và gửi email', async () => {
  const pool = await getPool();
  const evtRes = await apiJson('/events/EVT-02');
  const gaZone = evtRes.body.zones.find((z) => z.code === 'GA');
  const initialRemaining = gaZone.remaining;

  const hold = await apiJson('/orders/hold', {
    method: 'POST',
    body: JSON.stringify({ eventId: 'EVT-02', zoneId: gaZone.zoneId, quantity: 2 }),
  });
  assert.equal(hold.status, 200);
  const orderId = hold.body.orderId;

  const sbx = await apiJson('/payments/sandbox/create', {
    method: 'POST',
    body: JSON.stringify({ orderId, paymentMethod: 'VNPAY' }),
  });
  assert.equal(sbx.status, 200);
  assert.ok(sbx.body.signature);

  const webhook1 = await apiJson('/payments/webhook/vnpay', {
    method: 'POST',
    body: JSON.stringify({
      orderId,
      transactionRef: sbx.body.transactionRef,
      amount: sbx.body.amount,
      status: 'SUCCESS',
      signature: sbx.body.signature,
    }),
  });
  assert.equal(webhook1.status, 200);
  assert.equal(webhook1.body.ok, true);
  assert.equal(webhook1.body.tickets.length, 2);
  assert.notEqual(webhook1.body.tickets[0], webhook1.body.tickets[1], 'Ticket QR codes must be unique');
  assert.equal(webhook1.body.emailNotification?.sent, true, 'Confirmation email with QR must be dispatched');

  const emailPath = path.join(EMAIL_OUTBOX_DIR, webhook1.body.emailNotification.fileName);
  assert.ok(fs.existsSync(emailPath), 'Generated email HTML file should exist');

  // Gọi lại webhook lần 2 -> phải idempotent
  const webhook2 = await apiJson('/payments/webhook/vnpay', {
    method: 'POST',
    body: JSON.stringify({
      orderId,
      transactionRef: sbx.body.transactionRef,
      amount: sbx.body.amount,
      status: 'SUCCESS',
      signature: sbx.body.signature,
    }),
  });
  assert.equal(webhook2.status, 200);
  assert.equal(webhook2.body.idempotent, true);

  // Dọn dẹp dữ liệu test khỏi DB & outbox
  fs.unlinkSync(emailPath);
  await pool.request().input('oid', sql.NVarChar, orderId).query('DELETE FROM Tickets WHERE OrderId = @oid');
  await pool.request().input('oid', sql.NVarChar, orderId).query('DELETE FROM Payments WHERE OrderId = @oid');
  await pool.request().input('oid', sql.NVarChar, orderId).query('DELETE FROM Orders WHERE OrderId = @oid');
  await pool
    .request()
    .input('zid', sql.Int, gaZone.zoneId)
    .input('rem', sql.Int, initialRemaining)
    .query('UPDATE Zones SET Remaining = @rem WHERE ZoneId = @zid');
});
