// [DKAL-56] & [DKAL-70] Tiện ích sinh mã QR & xuất ảnh vé điện tử PNG (hỗ trợ tự động xuống dòng cho tên sự kiện dài)

const formatVND = (amount) => new Intl.NumberFormat('vi-VN').format(amount || 0) + 'đ';

// Sinh ma trận QR deterministic theo mã ticketCode
export function generateQrMatrix(code) {
  const size = 21;
  const grid = Array.from({ length: size }, () => Array(size).fill(false));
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
  drawFinder(0, size - 7);
  drawFinder(size - 7, 0);

  let hash = 2166136261;
  const text = code || 'DKAL';
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      const inFinder =
        (r < 8 && c < 8) || (r < 8 && c >= size - 8) || (r >= size - 8 && c < 8);
      if (inFinder) continue;
      hash ^= r * 31 + c * 17;
      hash = Math.imul(hash, 16777619);
      grid[r][c] = (hash & 1) === 1;
    }
  }
  return grid;
}

// [DKAL-70] Hàm tự động ngắt dòng (word-wrap) cho Canvas để không cắt cụt tên concert dài và không đè khung QR
export function wrapCanvasText(measureWidth, text, maxWidth, maxLines = 2) {
  const words = String(text || '').trim().split(/\s+/).filter(Boolean);
  if (!words.length) return [''];

  const lines = [];
  let currentLine = words[0];

  for (let i = 1; i < words.length; i++) {
    const candidate = `${currentLine} ${words[i]}`;
    if (measureWidth(candidate) <= maxWidth) {
      currentLine = candidate;
    } else {
      lines.push(currentLine);
      currentLine = words[i];
      if (lines.length === maxLines - 1) {
        // Gom các từ còn lại vào dòng cuối và chỉ thêm "..." nếu thực sự vượt quá maxWidth
        const rest = [currentLine, ...words.slice(i + 1)].join(' ');
        if (measureWidth(rest) <= maxWidth) {
          currentLine = rest;
        } else {
          let trimmed = rest;
          while (trimmed.length > 1 && measureWidth(`${trimmed}...`) > maxWidth) {
            trimmed = trimmed.slice(0, -1).trimEnd();
          }
          currentLine = `${trimmed}...`;
        }
        break;
      }
    }
  }
  lines.push(currentLine);
  return lines.slice(0, maxLines);
}

// [DKAL-56] & [DKAL-70] Xuất file ảnh vé điện tử QR (PNG) không bị cắt tên sự kiện
export function downloadTicketPng(ticket) {
  const canvas = document.createElement('canvas');
  canvas.width = 780;
  canvas.height = 360;
  const ctx = canvas.getContext('2d');

  // Nền vé & viền
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.strokeStyle = '#10b981';
  ctx.lineWidth = 4;
  ctx.strokeRect(8, 8, canvas.width - 16, canvas.height - 16);

  // Vùng chữ bên trái giới hạn tối đa 470px (cách khung QR bên phải tối thiểu 30px)
  const leftX = 32;
  const textMaxWidth = 470;
  const measure = (s) => ctx.measureText(s).width;

  // Tiêu đề thương hiệu
  ctx.fillStyle = '#10b981';
  ctx.font = 'bold 15px sans-serif';
  ctx.fillText('DKAL TICKET • VÉ ĐIỆN TỬ QR', leftX, 46);

  // [DKAL-70] Tên sự kiện tự động xuống tối đa 2 dòng, không cắt cụt ở 40 ký tự
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 20px sans-serif';
  const titleLines = wrapCanvasText(measure, ticket.eventTitle || 'Sự kiện âm nhạc DKAL', textMaxWidth, 2);
  let y = 84;
  titleLines.forEach((line) => {
    ctx.fillText(line, leftX, y);
    y += 28;
  });

  // Thời gian & Địa điểm (cũng hỗ trợ ngắt dòng an toàn)
  y += 8;
  ctx.fillStyle = '#cbd5e1';
  ctx.font = '15px sans-serif';
  ctx.fillText(`Thời gian: ${ticket.eventDateDisplay || ''}`, leftX, y);
  y += 26;

  const venueLines = wrapCanvasText(measure, `Địa điểm: ${ticket.venue || ''}`, textMaxWidth, 2);
  venueLines.forEach((line) => {
    ctx.fillText(line, leftX, y);
    y += 22;
  });

  y += 8;
  ctx.fillText(`Hạng vé: ${ticket.zoneName} (${ticket.zoneCode})`, leftX, y);

  y += 34;
  ctx.fillStyle = '#34d399';
  ctx.font = 'bold 18px sans-serif';
  ctx.fillText(`Giá vé: ${formatVND(ticket.price)}`, leftX, y);

  ctx.fillStyle = '#94a3b8';
  ctx.font = 'bold 14px monospace';
  ctx.fillText(`MÃ QR: ${ticket.ticketCode}`, leftX, 326);

  // Vẽ khung QR bên phải
  const qrX = 545;
  const qrY = 75;
  const qrSize = 189;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(qrX - 10, qrY - 10, qrSize + 20, qrSize + 20);

  const matrix = generateQrMatrix(ticket.ticketCode);
  const cell = qrSize / matrix.length;
  ctx.fillStyle = '#0f172a';
  matrix.forEach((row, r) =>
    row.forEach((on, c) => {
      if (on) ctx.fillRect(qrX + c * cell, qrY + r * cell, cell, cell);
    })
  );

  ctx.fillStyle = '#94a3b8';
  ctx.font = '12px sans-serif';
  ctx.fillText('Quét mã tại cổng sự kiện', qrX + 20, qrY + qrSize + 32);

  const link = document.createElement('a');
  link.download = `VeQR_${ticket.ticketCode}.png`;
  link.href = canvas.toDataURL('image/png');
  link.click();
}
