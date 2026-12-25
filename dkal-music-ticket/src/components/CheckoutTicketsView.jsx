import React, { useState, useEffect } from 'react';
import {
  Clock,
  CreditCard,
  CheckCircle2,
  AlertTriangle,
  Download,
  Ticket,
  Calendar,
  MapPin,
  ArrowLeft,
  QrCode,
  XCircle,
} from 'lucide-react';

const formatVND = (amount) => new Intl.NumberFormat('vi-VN').format(amount || 0) + 'đ';

// Sinh ma trận QR mô phỏng theo mã ticketCode (deterministic, không cần thư viện ngoài)
function generateQrMatrix(code) {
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
  for (let i = 0; i < code.length; i++) {
    hash ^= code.charCodeAt(i);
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

function TicketQrSvg({ code, size = 128 }) {
  const matrix = generateQrMatrix(code || 'DKAL');
  const cell = size / matrix.length;
  return (
    <svg
      width={size}
      height={size}
      viewBox={`0 0 ${size} ${size}`}
      className="bg-white p-1.5 rounded-xl shadow"
    >
      <rect width={size} height={size} fill="#ffffff" />
      {matrix.map((row, r) =>
        row.map((on, c) =>
          on ? (
            <rect
              key={`${r}-${c}`}
              x={c * cell}
              y={r * cell}
              width={cell + 0.2}
              height={cell + 0.2}
              fill="#0f172a"
            />
          ) : null
        )
      )}
    </svg>
  );
}

// [DKAL-56] Tải file ảnh vé điện tử QR (PNG) bằng Canvas thuần
function downloadTicketPng(ticket) {
  const canvas = document.createElement('canvas');
  canvas.width = 760;
  canvas.height = 320;
  const ctx = canvas.getContext('2d');

  // Nền vé
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.strokeStyle = '#10b981';
  ctx.lineWidth = 4;
  ctx.strokeRect(8, 8, canvas.width - 16, canvas.height - 16);

  // Thông tin bên trái
  ctx.fillStyle = '#10b981';
  ctx.font = 'bold 16px sans-serif';
  ctx.fillText('DKAL TICKET • VÉ ĐIỆN TỬ QR', 32, 48);

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 20px sans-serif';
  ctx.fillText((ticket.eventTitle || '').slice(0, 40), 32, 90);

  ctx.fillStyle = '#cbd5e1';
  ctx.font = '15px sans-serif';
  ctx.fillText(`Thời gian: ${ticket.eventDateDisplay || ''}`, 32, 130);
  ctx.fillText(`Địa điểm: ${(ticket.venue || '').slice(0, 48)}`, 32, 160);
  ctx.fillText(`Hạng vé: ${ticket.zoneName} (${ticket.zoneCode})`, 32, 195);

  ctx.fillStyle = '#34d399';
  ctx.font = 'bold 18px sans-serif';
  ctx.fillText(`Giá vé: ${formatVND(ticket.price)}`, 32, 235);

  ctx.fillStyle = '#94a3b8';
  ctx.font = 'bold 14px monospace';
  ctx.fillText(`MÃ QR: ${ticket.ticketCode}`, 32, 275);

  // Vẽ QR bên phải
  const qrX = 530;
  const qrY = 55;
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

  const link = document.createElement('a');
  link.download = `VeQR_${ticket.ticketCode}.png`;
  link.href = canvas.toDataURL('image/png');
  link.click();
}

// =========================================================================
// 1. MÀN HÌNH THANH TOÁN & ĐỒNG HỒ ĐẾM NGƯỢC GIỮ CHỖ 10 PHÚT ([DKAL-13, 14, 47])
// =========================================================================
export function CheckoutView({ pendingOrder, onPaySuccess, onCancelOrder, onOrderExpired, apiUrl, token }) {
  const [paymentMethod, setPaymentMethod] = useState('VNPAY');
  const [syncedExpiresAt, setSyncedExpiresAt] = useState(pendingOrder.holdExpiresAt || pendingOrder.expires_at);
  const [serverStatus, setServerStatus] = useState(pendingOrder.status || 'PENDING');
  const [secondsLeft, setSecondsLeft] = useState(() =>
    Math.max(0, Math.floor((new Date(pendingOrder.holdExpiresAt || pendingOrder.expires_at).getTime() - Date.now()) / 1000))
  );
  const [paying, setPaying] = useState(false);
  const [error, setError] = useState('');

  // [DKAL-47] Đồng bộ expires_at từ backend API khi mount / tải lại trang (F5) -> KHÔNG reset đồng hồ
  useEffect(() => {
    let active = true;
    if (!token || !pendingOrder?.orderId) return;
    fetch(`${apiUrl}/orders/${pendingOrder.orderId}`, {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!active || !data) return;
        setServerStatus(data.status);
        const exp = data.expires_at || data.holdExpiresAt;
        if (exp) {
          setSyncedExpiresAt(exp);
          const diff = Math.max(0, Math.floor((new Date(exp).getTime() - Date.now()) / 1000));
          setSecondsLeft(diff);
        }
        if (data.status === 'EXPIRED' && onOrderExpired) {
          onOrderExpired(pendingOrder.orderId);
        }
      })
      .catch(() => {
        // Giữ nguyên mốc syncedExpiresAt hiện có nếu offline
      });
    return () => {
      active = false;
    };
  }, [apiUrl, pendingOrder?.orderId, token, onOrderExpired]);

  // Tính thời gian còn lại từ mốc syncedExpiresAt của server
  useEffect(() => {
    const timer = setInterval(() => {
      const diff = Math.max(
        0,
        Math.floor((new Date(syncedExpiresAt).getTime() - Date.now()) / 1000)
      );
      setSecondsLeft(diff);
    }, 1000);
    return () => clearInterval(timer);
  }, [syncedExpiresAt]);

  // [DKAL-13 AC-2] Khi đồng hồ về 00:00, tự động đồng bộ backend để giải phóng vé về kho
  useEffect(() => {
    if (secondsLeft > 0 || serverStatus !== 'PENDING') return;
    setServerStatus('EXPIRED');
    if (token && pendingOrder?.orderId) {
      fetch(`${apiUrl}/orders/${pendingOrder.orderId}`, {
        headers: { Authorization: `Bearer ${token}` },
      })
        .then(() => {
          if (onOrderExpired) onOrderExpired(pendingOrder.orderId);
        })
        .catch(() => {});
    }
  }, [secondsLeft, serverStatus, apiUrl, pendingOrder?.orderId, token, onOrderExpired]);

  const mins = String(Math.floor(secondsLeft / 60)).padStart(2, '0');
  const secs = String(secondsLeft % 60).padStart(2, '0');
  const isExpired = secondsLeft <= 0;

  const handleConfirmPay = async () => {
    setError('');
    setPaying(true);
    try {
      const res = await fetch(`${apiUrl}/orders/${pendingOrder.orderId}/pay`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ paymentMethod }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Thanh toán thất bại');
      onPaySuccess(data);
    } catch (err) {
      setError(err.message);
    } finally {
      setPaying(false);
    }
  };

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      {/* Thanh đếm ngược 10 phút */}
      <div
        className={`p-4 rounded-2xl border flex items-center justify-between gap-4 ${
          isExpired
            ? 'bg-rose-500/15 border-rose-500/40 text-rose-200'
            : 'bg-amber-500/15 border-amber-500/40 text-amber-200'
        }`}
      >
        <div className="flex items-center gap-3">
          {isExpired ? (
            <AlertTriangle className="w-6 h-6 text-rose-400 shrink-0" />
          ) : (
            <Clock className="w-6 h-6 text-amber-400 shrink-0" />
          )}
          <div>
            <p className="text-sm font-extrabold">
              {isExpired
                ? 'Đã hết thời gian giữ chỗ 10 phút!'
                : 'Hệ thống đang khóa giữ chỗ tạm thời cho bạn'}
            </p>
            <p className="text-xs opacity-85">
              {isExpired
                ? 'Vé đã được tự động hoàn trả lại kho. Vui lòng quay lại chọn vé.'
                : 'Đồng hồ được đồng bộ từ máy chủ (nhấn F5 sẽ không bị reset thời gian).'}
            </p>
          </div>
        </div>
        <div className="px-4 py-2 rounded-xl bg-slate-950 font-mono text-2xl font-extrabold text-white shrink-0">
          {mins}:{secs}
        </div>
      </div>

      {/* Chi tiết đơn hàng & Chọn cổng thanh toán */}
      <div className="rounded-2xl bg-slate-900 border border-slate-800 p-6 space-y-5">
        <div className="flex items-center justify-between border-b border-slate-800 pb-4">
          <div>
            <span className="text-xs font-bold text-emerald-400">MÃ ĐƠN HÀNG: {pendingOrder.orderId}</span>
            <h2 className="text-lg font-extrabold text-white mt-0.5">{pendingOrder.eventTitle}</h2>
          </div>
          <span className="px-3 py-1 rounded-full text-xs font-bold bg-amber-500/20 text-amber-300">
            Chờ thanh toán
          </span>
        </div>

        <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 space-y-2 text-sm">
          <div className="flex justify-between">
            <span className="text-slate-400">Hạng vé đã chọn:</span>
            <span className="font-bold text-white">
              {pendingOrder.zone?.name} ({pendingOrder.zone?.code})
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-400">Số lượng:</span>
            <span className="font-bold text-white">{pendingOrder.quantity} vé</span>
          </div>
          <div className="flex justify-between pt-2 border-t border-slate-800">
            <span className="text-slate-300 font-semibold">Tổng tiền thanh toán:</span>
            <span className="text-xl font-extrabold text-emerald-400">
              {formatVND(pendingOrder.totalAmount)}
            </span>
          </div>
        </div>

        {/* Chọn phương thức thanh toán VNPay / MoMo */}
        <div className="space-y-2.5">
          <p className="text-xs font-bold uppercase tracking-wider text-slate-400">
            Chọn cổng thanh toán trực tuyến
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => setPaymentMethod('VNPAY')}
              className={`p-4 rounded-xl border text-left flex items-center gap-3 transition ${
                paymentMethod === 'VNPAY'
                  ? 'bg-blue-500/15 border-blue-400 ring-2 ring-blue-400/30'
                  : 'bg-slate-950 border-slate-800 hover:border-slate-700'
              }`}
            >
              <CreditCard className="w-6 h-6 text-blue-400 shrink-0" />
              <div>
                <p className="font-bold text-white text-sm">Cổng thanh toán VNPay</p>
                <p className="text-xs text-slate-400">ATM nội địa / QR Banking / Visa</p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => setPaymentMethod('MOMO')}
              className={`p-4 rounded-xl border text-left flex items-center gap-3 transition ${
                paymentMethod === 'MOMO'
                  ? 'bg-pink-500/15 border-pink-400 ring-2 ring-pink-400/30'
                  : 'bg-slate-950 border-slate-800 hover:border-slate-700'
              }`}
            >
              <QrCode className="w-6 h-6 text-pink-400 shrink-0" />
              <div>
                <p className="font-bold text-white text-sm">Ví điện tử MoMo</p>
                <p className="text-xs text-slate-400">Quét mã MoMo xác nhận tức thì</p>
              </div>
            </button>
          </div>
        </div>

        {error && (
          <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/40 text-xs text-rose-300">
            {error}
          </div>
        )}

        <div className="flex flex-col sm:flex-row gap-3 pt-2">
          <button
            type="button"
            onClick={() => onCancelOrder(pendingOrder.orderId)}
            className="sm:w-1/3 py-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold text-sm inline-flex items-center justify-center gap-1.5 transition"
          >
            <XCircle className="w-4 h-4" /> Hủy giữ chỗ
          </button>
          <button
            type="button"
            disabled={isExpired || paying}
            onClick={handleConfirmPay}
            className="sm:w-2/3 py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:bg-slate-800 disabled:text-slate-500 text-slate-950 font-extrabold text-sm inline-flex items-center justify-center gap-2 shadow-lg shadow-emerald-500/20 transition"
          >
            <CheckCircle2 className="w-4 h-4" />
            <span>
              {paying
                ? 'Đang xác nhận thanh toán...'
                : `Xác nhận thanh toán ${formatVND(pendingOrder.totalAmount)} (${paymentMethod})`}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}

// =========================================================================
// 2. MÀN HÌNH QUẢN LÝ VÉ CỦA TÔI & TẢI FILE VÉ QR ([DKAL-17, DKAL-56])
// =========================================================================
export function MyTicketsView({ tickets, loading, onBack, lastNotification }) {
  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <button
            onClick={onBack}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-400 hover:text-emerald-400 mb-1"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> Quay lại Trang chủ
          </button>
          <h1 className="text-2xl font-extrabold text-white flex items-center gap-2">
            <Ticket className="w-6 h-6 text-emerald-400" /> Quản Lý Vé Điện Tử QR Của Tôi
          </h1>
        </div>
        <span className="px-3 py-1 rounded-full text-xs font-bold bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
          Tổng cộng: {tickets.length} vé
        </span>
      </div>

      {/* [DKAL-56] Thông báo xác nhận đặt vé thành công */}
      {lastNotification && (
        <div className="p-4 rounded-2xl bg-emerald-500/15 border border-emerald-500/40 flex items-start gap-3">
          <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
          <div className="text-sm text-emerald-200">
            <p className="font-bold">Đặt vé & thanh toán thành công!</p>
            <p className="text-xs opacity-90 mt-0.5">{lastNotification}</p>
          </div>
        </div>
      )}

      {loading ? (
        <div className="p-10 text-center text-slate-400 text-sm">Đang tải danh sách vé từ SQL Server...</div>
      ) : tickets.length === 0 ? (
        <div className="p-12 rounded-2xl bg-slate-900/60 border border-slate-800 text-center space-y-3">
          <Ticket className="w-12 h-12 text-slate-600 mx-auto" />
          <p className="text-white font-bold">Bạn chưa có vé sự kiện nào</p>
          <p className="text-xs text-slate-400">Hãy chọn một sự kiện âm nhạc trên Trang chủ để đặt vé ngay!</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {tickets.map((tk) => {
            const checkedIn = tk.status === 'CHECKED_IN';
            return (
              <div
                key={tk.ticketId}
                className="rounded-2xl bg-slate-900/90 border border-slate-800 overflow-hidden flex flex-col justify-between shadow-xl"
              >
                <div className="p-5 flex gap-4 items-start">
                  <div className="shrink-0">
                    <TicketQrSvg code={tk.ticketCode} size={112} />
                  </div>
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs font-extrabold text-emerald-400">
                        {tk.ticketCode}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          checkedIn
                            ? 'bg-slate-700 text-slate-300'
                            : 'bg-emerald-500/20 text-emerald-300'
                        }`}
                      >
                        {checkedIn ? 'Đã Check-in' : 'Hợp lệ'}
                      </span>
                    </div>
                    <h3 className="font-bold text-sm text-white line-clamp-2">{tk.eventTitle}</h3>
                    <p className="text-xs text-slate-400 flex items-center gap-1.5">
                      <Calendar className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                      <span className="truncate">{tk.eventDateDisplay}</span>
                    </p>
                    <p className="text-xs text-slate-400 flex items-center gap-1.5">
                      <MapPin className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                      <span className="truncate">{tk.regionName}</span>
                    </p>
                    <p className="text-xs text-slate-300 pt-1">
                      Hạng vé: <strong className="text-white">{tk.zoneName}</strong> •{' '}
                      <strong className="text-emerald-400">{formatVND(tk.price)}</strong>
                    </p>
                  </div>
                </div>

                <div className="px-5 py-3 bg-slate-950/90 border-t border-slate-800 flex items-center justify-between">
                  <span className="text-[11px] text-slate-400">
                    Đơn: {tk.orderId} ({tk.paymentMethod || 'VNPAY'})
                  </span>
                  <button
                    type="button"
                    onClick={() => downloadTicketPng(tk)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border border-emerald-500/30 transition"
                  >
                    <Download className="w-3.5 h-3.5" /> Tải ảnh vé QR
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
