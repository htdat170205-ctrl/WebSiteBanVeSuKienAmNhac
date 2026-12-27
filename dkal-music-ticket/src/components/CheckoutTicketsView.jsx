import React, { useState, useEffect, useMemo } from 'react';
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
  Search,
  Copy,
  Maximize2,
  X,
  RefreshCw,
  Receipt,
  Check,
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
// 2. MÀN HÌNH QUẢN LÝ VÉ CỦA TÔI, LỊCH SỬ ĐƠN HÀNG & TẢI FILE VÉ QR ([DKAL-17, DKAL-56, DKAL-70])
// =========================================================================
export function MyTicketsView({
  tickets,
  loading,
  onBack,
  lastNotification,
  apiUrl,
  token,
  onRefreshTickets,
}) {
  const [activeTab, setActiveTab] = useState('tickets'); // 'tickets' | 'orders'
  const [statusFilter, setStatusFilter] = useState('ALL'); // ALL | VALID | CHECKED_IN
  const [searchQuery, setSearchQuery] = useState('');
  const [resentTicketCode, setResentTicketCode] = useState('');
  const [downloadedCode, setDownloadedCode] = useState('');
  const [copiedCode, setCopiedCode] = useState('');
  const [zoomTicket, setZoomTicket] = useState(null);

  // [DKAL-17] Lịch sử đơn hàng cá nhân từ SQL Server
  const [myOrders, setMyOrders] = useState([]);
  const [loadingOrders, setLoadingOrders] = useState(false);

  const loadMyOrders = async () => {
    if (!apiUrl || !token) return;
    setLoadingOrders(true);
    try {
      const res = await fetch(`${apiUrl}/orders/my`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) setMyOrders(await res.json());
    } finally {
      setLoadingOrders(false);
    }
  };

  useEffect(() => {
    if (activeTab === 'orders') {
      loadMyOrders();
    }
  }, [activeTab, token]);

  // Thống kê cá nhân [DKAL-17]
  const stats = useMemo(() => {
    const validCount = tickets.filter((t) => t.status !== 'CHECKED_IN').length;
    const checkedInCount = tickets.filter((t) => t.status === 'CHECKED_IN').length;
    const totalSpent = tickets.reduce((sum, t) => sum + (Number(t.price) || 0), 0);
    return { total: tickets.length, validCount, checkedInCount, totalSpent };
  }, [tickets]);

  // Lọc & tìm kiếm vé [DKAL-17]
  const filteredTickets = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return tickets.filter((tk) => {
      const matchStatus =
        statusFilter === 'ALL' ||
        (statusFilter === 'VALID' && tk.status !== 'CHECKED_IN') ||
        (statusFilter === 'CHECKED_IN' && tk.status === 'CHECKED_IN');
      const matchQuery =
        !q ||
        (tk.eventTitle || '').toLowerCase().includes(q) ||
        (tk.ticketCode || '').toLowerCase().includes(q) ||
        (tk.regionName || '').toLowerCase().includes(q) ||
        (tk.zoneName || '').toLowerCase().includes(q);
      return matchStatus && matchQuery;
    });
  }, [tickets, statusFilter, searchQuery]);

  const handleResendNotification = (tk) => {
    setResentTicketCode(tk.ticketCode);
    setTimeout(() => setResentTicketCode(''), 3500);
  };

  const handleDownloadQr = (tk) => {
    downloadTicketPng(tk);
    setDownloadedCode(tk.ticketCode);
    setTimeout(() => setDownloadedCode(''), 2500);
  };

  const handleCopyCode = async (code) => {
    try {
      await navigator.clipboard.writeText(code);
    } catch {
      // fallback ignore
    }
    setCopiedCode(code);
    setTimeout(() => setCopiedCode(''), 2000);
  };

  const orderStatusBadge = (st) => {
    switch (st) {
      case 'PAID':
        return 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30';
      case 'PENDING':
        return 'bg-amber-500/20 text-amber-300 border-amber-500/30';
      case 'EXPIRED':
        return 'bg-rose-500/20 text-rose-300 border-rose-500/30';
      default:
        return 'bg-slate-700/70 text-slate-300 border-slate-600';
    }
  };

  const orderStatusLabel = (st) => {
    switch (st) {
      case 'PAID':
        return 'Đã thanh toán';
      case 'PENDING':
        return 'Đang giữ chỗ';
      case 'EXPIRED':
        return 'Hết hạn 10p';
      case 'CANCELLED':
        return 'Đã hủy';
      default:
        return st;
    }
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <button
            onClick={onBack}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-400 hover:text-emerald-400 mb-1"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> Quay lại Trang chủ
          </button>
          <h1 className="text-2xl font-extrabold text-white flex items-center gap-2">
            <Ticket className="w-6 h-6 text-emerald-400" /> Quản Lý Vé Của Tôi (DKAL-17)
          </h1>
        </div>
        <button
          type="button"
          onClick={() => {
            onRefreshTickets && onRefreshTickets();
            if (activeTab === 'orders') loadMyOrders();
          }}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 transition"
        >
          <RefreshCw className="w-3.5 h-3.5 text-emerald-400" /> Làm mới dữ liệu
        </button>
      </div>

      {/* [DKAL-17] 4 Thẻ thống kê vé cá nhân */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="p-4 rounded-2xl bg-slate-900/90 border border-slate-800">
          <span className="text-xs text-slate-400 block">Tổng vé sở hữu</span>
          <span className="text-2xl font-extrabold text-white mt-1 block">{stats.total} vé</span>
        </div>
        <div className="p-4 rounded-2xl bg-slate-900/90 border border-slate-800">
          <span className="text-xs text-slate-400 block">Vé hợp lệ (Sắp đi)</span>
          <span className="text-2xl font-extrabold text-emerald-400 mt-1 block">
            {stats.validCount} vé
          </span>
        </div>
        <div className="p-4 rounded-2xl bg-slate-900/90 border border-slate-800">
          <span className="text-xs text-slate-400 block">Đã Check-in tại cổng</span>
          <span className="text-2xl font-extrabold text-amber-400 mt-1 block">
            {stats.checkedInCount} vé
          </span>
        </div>
        <div className="p-4 rounded-2xl bg-slate-900/90 border border-slate-800">
          <span className="text-xs text-slate-400 block">Tổng giá trị vé</span>
          <span className="text-xl sm:text-2xl font-extrabold text-cyan-400 mt-1 block">
            {formatVND(stats.totalSpent)}
          </span>
        </div>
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
            Đã gửi lại thông báo xác nhận đặt vé kèm mã QR{' '}
            <strong className="font-mono">{resentTicketCode}</strong> về email đăng ký của bạn!
          </span>
        </div>
      )}

      {/* Tabs chuyển đổi: Vé điện tử QR vs Lịch sử đơn hàng */}
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-800 pb-3">
        <button
          type="button"
          onClick={() => setActiveTab('tickets')}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition ${
            activeTab === 'tickets'
              ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
              : 'bg-slate-900 text-slate-400 hover:text-white border border-slate-800'
          }`}
        >
          <QrCode className="w-4 h-4" /> Vé điện tử QR ({tickets.length})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('orders')}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition ${
            activeTab === 'orders'
              ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
              : 'bg-slate-900 text-slate-400 hover:text-white border border-slate-800'
          }`}
        >
          <Receipt className="w-4 h-4" /> Lịch sử đơn đặt vé
        </button>
      </div>

      {/* ==================== TAB 1: DANH SÁCH VÉ ĐIỆN TỬ QR ==================== */}
      {activeTab === 'tickets' && (
        <>
          {/* Thanh tìm kiếm & lọc trạng thái vé [DKAL-17] */}
          <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between p-3.5 rounded-2xl bg-slate-900/90 border border-slate-800">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Tìm theo tên sự kiện, mã QR (DKAL-...), khu vực, hạng vé..."
                className="w-full pl-9 pr-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500"
              />
            </div>
            <div className="flex items-center gap-1.5">
              {[
                { id: 'ALL', label: `Tất cả (${stats.total})` },
                { id: 'VALID', label: `Hợp lệ (${stats.validCount})` },
                { id: 'CHECKED_IN', label: `Đã Check-in (${stats.checkedInCount})` },
              ].map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setStatusFilter(f.id)}
                  className={`px-3 py-2 rounded-xl text-xs font-bold transition ${
                    statusFilter === f.id
                      ? 'bg-emerald-500 text-slate-950'
                      : 'bg-slate-950 text-slate-400 hover:text-white border border-slate-800'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          {loading ? (
            <div className="p-10 text-center text-slate-400 text-sm">
              Đang tải danh sách vé từ SQL Server...
            </div>
          ) : filteredTickets.length === 0 ? (
            <div className="p-12 rounded-2xl bg-slate-900/60 border border-slate-800 text-center space-y-3">
              <Ticket className="w-12 h-12 text-slate-600 mx-auto" />
              <p className="text-white font-bold">
                {tickets.length === 0
                  ? 'Bạn chưa có vé sự kiện nào'
                  : 'Không tìm thấy vé nào khớp bộ lọc'}
              </p>
              <p className="text-xs text-slate-400">
                {tickets.length === 0
                  ? 'Hãy chọn một sự kiện âm nhạc trên Trang chủ để đặt vé ngay!'
                  : 'Hãy thử xóa từ khóa tìm kiếm hoặc chọn tab "Tất cả".'}
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {filteredTickets.map((tk) => {
                const checkedIn = tk.status === 'CHECKED_IN';
                const justDownloaded = downloadedCode === tk.ticketCode;
                const justCopied = copiedCode === tk.ticketCode;
                return (
                  <div
                    key={tk.ticketId}
                    className="rounded-2xl bg-slate-900/90 border border-slate-800 hover:border-emerald-500/40 transition overflow-hidden flex flex-col justify-between shadow-xl"
                  >
                    <div className="p-5 flex gap-4 items-start">
                      <button
                        type="button"
                        onClick={() => setZoomTicket(tk)}
                        title="Bấm để phóng to mã QR Check-in"
                        className="shrink-0 group relative rounded-xl focus:outline-none"
                      >
                        <TicketQrSvg code={tk.ticketCode} size={112} />
                        <span className="absolute bottom-1.5 right-1.5 p-1 rounded-md bg-slate-950/85 text-emerald-400 opacity-0 group-hover:opacity-100 transition">
                          <Maximize2 className="w-3.5 h-3.5" />
                        </span>
                      </button>

                      <div className="min-w-0 flex-1 space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <button
                            type="button"
                            onClick={() => handleCopyCode(tk.ticketCode)}
                            title="Bấm để sao chép mã QR"
                            className="inline-flex items-center gap-1 font-mono text-xs font-extrabold text-emerald-400 hover:text-emerald-300"
                          >
                            <span>{tk.ticketCode}</span>
                            {justCopied ? (
                              <Check className="w-3.5 h-3.5 text-emerald-300" />
                            ) : (
                              <Copy className="w-3 h-3 opacity-70" />
                            )}
                          </button>
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                              checkedIn
                                ? 'bg-amber-500/20 text-amber-300'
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
                          <span className="truncate">{tk.venue || tk.regionName}</span>
                        </p>
                        <p className="text-xs text-slate-300 pt-1">
                          Hạng vé: <strong className="text-white">{tk.zoneName}</strong> •{' '}
                          <strong className="text-emerald-400">{formatVND(tk.price)}</strong>
                        </p>
                        {checkedIn && tk.checkedInAtDisplay && (
                          <p className="text-[11px] text-amber-300/90">
                            Đã check-in lúc: {tk.checkedInAtDisplay}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="px-5 py-3 bg-slate-950/90 border-t border-slate-800 flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[11px] text-slate-400">
                        Đơn: {tk.orderId} ({tk.paymentMethod || 'VNPAY'})
                      </span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setZoomTicket(tk)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 transition"
                        >
                          <Maximize2 className="w-3.5 h-3.5 text-emerald-400" /> Phóng to QR
                        </button>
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
                          {justDownloaded ? 'Đã tải PNG!' : 'Tải PNG'}
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}

      {/* ==================== TAB 2: LỊCH SỬ ĐƠN ĐẶT VÉ ([DKAL-17]) ==================== */}
      {activeTab === 'orders' && (
        <div className="rounded-2xl bg-slate-900 border border-slate-800 overflow-hidden">
          <div className="p-4 border-b border-slate-800 flex items-center justify-between">
            <h3 className="font-bold text-white text-sm">Lịch Sử Giao Dịch & Đơn Đặt Vé</h3>
            <span className="text-xs text-slate-400">{myOrders.length} đơn hàng</span>
          </div>
          {loadingOrders ? (
            <div className="p-10 text-center text-slate-400 text-sm">Đang tải lịch sử đơn hàng...</div>
          ) : myOrders.length === 0 ? (
            <div className="p-10 text-center text-slate-400 text-sm">Bạn chưa có đơn đặt vé nào.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-950 text-slate-400 uppercase">
                  <tr>
                    <th className="p-3.5">Mã đơn</th>
                    <th className="p-3.5">Sự kiện & Khu vực</th>
                    <th className="p-3.5">Hạng vé & SL</th>
                    <th className="p-3.5">Tổng tiền</th>
                    <th className="p-3.5">Cổng TT</th>
                    <th className="p-3.5">Trạng thái</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/80">
                  {myOrders.map((ord) => (
                    <tr key={`${ord.orderId}-${ord.zoneCode}`} className="hover:bg-slate-800/30">
                      <td className="p-3.5 font-mono font-bold text-emerald-400">
                        <div>{ord.orderId}</div>
                        <div className="text-[10px] font-sans text-slate-500 font-normal">
                          {ord.createdAtDisplay}
                        </div>
                      </td>
                      <td className="p-3.5">
                        <p className="font-semibold text-white line-clamp-1 max-w-xs">
                          {ord.eventTitle}
                        </p>
                        <p className="text-slate-400">{ord.regionName}</p>
                      </td>
                      <td className="p-3.5 text-slate-300">
                        {ord.zoneName} ({ord.zoneCode}) × <strong>{ord.quantity}</strong>
                      </td>
                      <td className="p-3.5 font-extrabold text-emerald-400">
                        {formatVND(ord.totalAmount)}
                      </td>
                      <td className="p-3.5 text-slate-300">{ord.paymentMethod || '—'}</td>
                      <td className="p-3.5">
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${orderStatusBadge(
                            ord.status
                          )}`}
                        >
                          {orderStatusLabel(ord.status)}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* MODAL PHÓNG TO MÃ QR CHECK-IN TẠI CỔNG ([DKAL-17]) */}
      {zoomTicket && (
        <div
          onClick={() => setZoomTicket(null)}
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-slate-900 border border-slate-700 rounded-2xl max-w-sm w-full p-6 text-center space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-extrabold uppercase tracking-wider text-emerald-400">
                Mã QR Check-in Tại Cổng
              </span>
              <button
                type="button"
                onClick={() => setZoomTicket(null)}
                className="p-1.5 rounded-lg bg-slate-800 text-slate-400 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex justify-center py-2">
              <TicketQrSvg code={zoomTicket.ticketCode} size={220} />
            </div>

            <div className="space-y-1">
              <p className="font-mono text-lg font-extrabold text-emerald-400">
                {zoomTicket.ticketCode}
              </p>
              <h4 className="text-sm font-bold text-white">{zoomTicket.eventTitle}</h4>
              <p className="text-xs text-slate-400">{zoomTicket.eventDateDisplay}</p>
              <p className="text-xs text-slate-300">
                {zoomTicket.zoneName} •{' '}
                <strong className="text-emerald-400">{formatVND(zoomTicket.price)}</strong>
              </p>
            </div>

            <div className="flex gap-2 pt-2">
              <button
                type="button"
                onClick={() => handleCopyCode(zoomTicket.ticketCode)}
                className="flex-1 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-xs inline-flex items-center justify-center gap-1.5"
              >
                {copiedCode === zoomTicket.ticketCode ? (
                  <>
                    <Check className="w-4 h-4 text-emerald-400" /> Đã sao chép
                  </>
                ) : (
                  <>
                    <Copy className="w-4 h-4" /> Sao chép mã
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={() => handleDownloadQr(zoomTicket)}
                className="flex-1 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold text-xs inline-flex items-center justify-center gap-1.5"
              >
                <Download className="w-4 h-4" /> Tải vé PNG
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
