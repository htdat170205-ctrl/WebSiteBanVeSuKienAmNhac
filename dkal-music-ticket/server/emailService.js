// Dịch vụ gửi email xác nhận vé điện tử QR (DKAL-14 AC-2)
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const EMAIL_OUTBOX_DIR = path.join(__dirname, 'sent-emails');

function generateQrSvgString(code, size = 120) {
  const dim = 21;
  const grid = Array.from({ length: dim }, () => Array(dim).fill(false));
  const drawFinder = (r0, c0) => {
    for (let r = 0; r < 7; r++) {
      for (let c = 0; c < 7; c++) {
        const border = r === 0 || r === 6 || c === 0 || c === 6;
        const center = r >= 2 && r <= 4 && c >= 2 && c <= 4;
        grid[r0 + r][c0 + c] = border || center;
      }
    }
  };
  drawFinder(0, 0);
  drawFinder(0, dim - 7);
  drawFinder(dim - 7, 0);

  let hash = 2166136261;
  for (let i = 0; i < code.length; i++) {
    hash ^= code.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  for (let r = 0; r < dim; r++) {
    for (let c = 0; c < dim; c++) {
      const inFinder = (r < 8 && c < 8) || (r < 8 && c >= dim - 8) || (r >= dim - 8 && c < 8);
      if (inFinder) continue;
      hash ^= r * 31 + c * 17;
      hash = Math.imul(hash, 16777619);
      grid[r][c] = (hash & 1) === 1;
    }
  }

  const cell = size / dim;
  const rects = [];
  for (let r = 0; r < dim; r++) {
    for (let c = 0; c < dim; c++) {
      if (grid[r][c]) {
        rects.push(`<rect x="${(c * cell).toFixed(2)}" y="${(r * cell).toFixed(2)}" width="${(cell + 0.2).toFixed(2)}" height="${(cell + 0.2).toFixed(2)}" fill="#0f172a" />`);
      }
    }
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" style="background:#ffffff;padding:6px;border-radius:8px;"><rect width="${size}" height="${size}" fill="#ffffff"/>${rects.join('')}</svg>`;
}

/**
 * Tạo và lưu email xác nhận vé điện tử kèm mã QR cho khách hàng.
 */
export function sendTicketConfirmationEmail({
  toEmail,
  customerName,
  orderId,
  eventTitle,
  venue,
  eventDateDisplay,
  zoneName,
  paymentMethod,
  transactionRef,
  totalAmount,
  tickets,
}) {
  fs.mkdirSync(EMAIL_OUTBOX_DIR, { recursive: true });
  const subject = `[DKAL Ticket] Vé điện tử QR cho đơn hàng ${orderId} - ${eventTitle}`;
  const ticketCards = (tickets || [])
    .map(
      (code) => `
      <div style="border:1px solid #cbd5e1;border-radius:12px;padding:14px;margin:12px 0;display:flex;gap:16px;align-items:center;background:#f8fafc;">
        <div>${generateQrSvgString(code, 110)}</div>
        <div>
          <div style="font-family:monospace;font-weight:bold;color:#059669;font-size:15px;">${code}</div>
          <div style="font-weight:bold;color:#0f172a;margin-top:4px;">${eventTitle}</div>
          <div style="color:#475569;font-size:13px;">Hạng vé: ${zoneName}</div>
          <div style="color:#475569;font-size:13px;">Thời gian: ${eventDateDisplay}</div>
          <div style="color:#475569;font-size:13px;">Địa điểm: ${venue}</div>
        </div>
      </div>`
    )
    .join('');

  const html = `<!DOCTYPE html>
<html lang="vi">
<head><meta charset="utf-8" /><title>${subject}</title></head>
<body style="font-family:Arial,sans-serif;background:#f1f5f9;padding:24px;color:#0f172a;">
  <div style="max-width:640px;margin:0 auto;background:#ffffff;border-radius:16px;padding:24px;border:1px solid #e2e8f0;">
    <h2 style="color:#059669;margin-top:0;">DKAL Music Ticket — Xác nhận thanh toán & Vé QR</h2>
    <p>Xin chào <strong>${customerName || 'Quý khách'}</strong>,</p>
    <p>Đơn hàng <strong>${orderId}</strong> đã thanh toán thành công qua <strong>${paymentMethod}</strong> (Mã GD: <code>${transactionRef}</code>, Tổng tiền: <strong>${new Intl.NumberFormat('vi-VN').format(totalAmount || 0)}đ</strong>).</p>
    <p>Dưới đây là <strong>${(tickets || []).length} vé điện tử QR</strong> của bạn. Vui lòng xuất trình mã QR này tại cổng check-in sự kiện:</p>
    ${ticketCards}
    <p style="font-size:12px;color:#64748b;margin-top:20px;">Email được gửi tự động từ hệ thống DKAL Music Ticket.</p>
  </div>
</body>
</html>`;

  const fileName = `${orderId}_${Date.now()}.html`;
  const filePath = path.join(EMAIL_OUTBOX_DIR, fileName);
  fs.writeFileSync(filePath, html, 'utf8');

  return {
    sent: true,
    to: toEmail,
    subject,
    ticketCount: (tickets || []).length,
    fileName,
    sentAt: new Date().toISOString(),
  };
}
