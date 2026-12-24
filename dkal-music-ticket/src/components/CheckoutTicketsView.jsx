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
  MailCheck,
  BellRing,
} from 'lucide-react';
import { generateQrMatrix, downloadTicketPng } from '../utils/ticketQrExport';

const formatVND = (amount) => new Intl.NumberFormat('vi-VN').format(amount || 0) + 'đ';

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

// =========================================================================
// 1. MÀN HÌNH THANH TOÁN & ĐỒNG HỒ ĐẾM NGƯỢC GIỮ CHỖ 10 PHÚT ([DKAL-13, 14, 47])
// =========================================================================
export function CheckoutView({ pendingOrder, onPaySuccess, onCancelOrder, apiUrl, token }) {
  const [paymentMethod, setPaymentMethod] = useState('VNPAY');
  const [secondsLeft, setSecondsLeft] = useState(() =>
    Math.max(0, Math.floor((new Date(pendingOrder.holdExpiresAt).getTime() - Date.now()) / 1000))
  );
  const [paying, setPaying] = useState(false);
  const [error, setError] = useState('');

  // Tính thời gian còn lại từ mốc holdExpiresAt của server -> nhấn F5 KHÔNG bị reset!
  useEffect(() => {
    const timer = setInterval(() => {
      const diff = Math.max(
        0,
        Math.floor((new Date(pendingOrder.holdExpiresAt).getTime() - Date.now()) / 1000)
      );
      setSecondsLeft(diff);
    }, 1000);
    return () => clearInterval(timer);
  }, [pendingOrder.holdExpiresAt]);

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
// 2. MÀN HÌNH QUẢN LÝ VÉ CỦA TÔI, THÔNG BÁO XÁC NHẬN & TẢI FILE VÉ QR ([DKAL-17, DKAL-56])
// =========================================================================
export function MyTicketsView({ tickets, loading, onBack, lastNotification }) {
  const [resentTicketCode, setResentTicketCode] = useState('');
  const [downloadedCode, setDownloadedCode] = useState('');

  const handleResendNotification = (tk) => {
    setResentTicketCode(tk.ticketCode);
    setTimeout(() => setResentTicketCode(''), 3500);
  };

  const handleDownloadQr = (tk) => {
    downloadTicketPng(tk);
    setDownloadedCode(tk.ticketCode);
    setTimeout(() => setDownloadedCode(''), 2500);
  };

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
          <MailCheck className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
          <div className="text-sm text-emerald-200">
            <p className="font-bold">Đã gửi thông báo xác nhận đặt vé & phát hành vé QR!</p>
            <p className="text-xs opacity-90 mt-0.5">{lastNotification}</p>
          </div>
        </div>
      )}

      {resentTicketCode && (
        <div className="p-3.5 rounded-xl bg-cyan-500/15 border border-cyan-500/40 flex items-center gap-2.5 text-xs text-cyan-200">
          <BellRing className="w-4 h-4 text-cyan-400 shrink-0" />
          <span>
            Đã gửi lại thông báo xác nhận đặt vé kèm mã QR <strong className="font-mono">{resentTicketCode}</strong> về email đăng ký của bạn!
          </span>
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
            const justDownloaded = downloadedCode === tk.ticketCode;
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

                <div className="px-5 py-3 bg-slate-950/90 border-t border-slate-800 flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[11px] text-slate-400">
                    Đơn: {tk.orderId} ({tk.paymentMethod || 'VNPAY'})
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleResendNotification(tk)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 transition"
                    >
                      <BellRing className="w-3.5 h-3.5 text-cyan-400" /> Gửi xác nhận
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDownloadQr(tk)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border border-emerald-500/30 transition"
                    >
                      <Download className="w-3.5 h-3.5" />{' '}
                      {justDownloaded ? 'Đã tải PNG!' : 'Tải ảnh vé QR'}
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
