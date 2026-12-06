import React, { useState, useEffect, useCallback } from 'react';
import {
  BarChart3,
  QrCode,
  Download,
  PlusCircle,
  Trash2,
  CheckCircle2,
  AlertTriangle,
  ArrowLeft,
  DollarSign,
  Ticket,
  Users,
  MapPin,
  Upload,
  Pencil,
  X,
} from 'lucide-react';

const formatVND = (amount) => new Intl.NumberFormat('vi-VN').format(amount || 0) + 'đ';

// [DKAL-18, DKAL-19, DKAL-29, DKAL-50, DKAL-57]: Admin & Organizer Dashboard, Check-in QR & Xuất Excel/CSV
export default function AdminDashboardView({
  apiUrl,
  token,
  currentUser,
  events,
  regions,
  categories,
  onRefreshEvents,
  onBack,
}) {
  const [activeTab, setActiveTab] = useState('stats'); // stats | checkin | events
  const [stats, setStats] = useState(null);
  const [qrInput, setQrInput] = useState('');
  const [checkinResult, setCheckinResult] = useState(null);
  const [exporting, setExporting] = useState(false);

  // Form tạo / sửa sự kiện & upload ảnh
  const emptyForm = {
    title: '',
    description: '',
    regionId: 'HCM',
    categoryId: 'LIVE_CONCERT',
    venue: '',
    eventDate: '2027-01-15T19:30',
    artists: '',
    imageUrl: '',
    status: 'AVAILABLE',
    vipPrice: 2500000,
    gaPrice: 750000,
  };
  const [newEvent, setNewEvent] = useState(emptyForm);
  const [editingId, setEditingId] = useState(null);
  const [uploadingImg, setUploadingImg] = useState(false);
  const [createMsg, setCreateMsg] = useState('');

  const handleImageFileChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      setCreateMsg('Lỗi: Vui lòng chọn ảnh nhỏ hơn 5MB.');
      return;
    }
    setUploadingImg(true);
    setCreateMsg('');
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const res = await fetch(`${apiUrl}/admin/upload`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ dataUrl: reader.result, fileName: file.name }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Upload ảnh thất bại');
        setNewEvent((prev) => ({ ...prev, imageUrl: data.imageUrl }));
      } catch (err) {
        setCreateMsg('Lỗi upload ảnh: ' + err.message);
      } finally {
        setUploadingImg(false);
      }
    };
    reader.readAsDataURL(file);
  };

  const startEditEvent = (ev) => {
    const dt = new Date(ev.date);
    const pad = (n) => String(n).padStart(2, '0');
    const localDt = `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())}T${pad(dt.getHours())}:${pad(dt.getMinutes())}`;
    setEditingId(ev.id);
    setCreateMsg('');
    setNewEvent({
      title: ev.title || '',
      description: ev.description || '',
      regionId: ev.regionId || 'HCM',
      categoryId: ev.category || 'LIVE_CONCERT',
      venue: ev.venue || '',
      eventDate: localDt,
      artists: (ev.artists || []).join(', '),
      imageUrl: ev.image || '',
      status: ev.status || 'AVAILABLE',
      vipPrice: ev.maxPrice || 2500000,
      gaPrice: ev.minPrice || 750000,
    });
  };

  const loadStats = useCallback(async () => {
    try {
      const res = await fetch(`${apiUrl}/admin/stats`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) setStats(await res.json());
    } catch {
      // ignore
    }
  }, [apiUrl, token]);

  useEffect(() => {
    loadStats();
  }, [loadStats]);

  // [DKAL-19] Check-in mã QR tại cổng
  const handleCheckin = async (e) => {
    e.preventDefault();
    setCheckinResult(null);
    try {
      const res = await fetch(`${apiUrl}/admin/checkin`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ ticketCode: qrInput }),
      });
      const data = await res.json();
      setCheckinResult({ ok: res.ok && data.ok, message: data.message || data.error, ticket: data.ticket });
      if (res.ok) {
        setQrInput('');
        loadStats();
      }
    } catch (err) {
      setCheckinResult({ ok: false, message: err.message });
    }
  };

  // [DKAL-50] & [DKAL-57] Xuất file báo cáo Excel/CSV
  const handleExportCsv = async () => {
    setExporting(true);
    try {
      const res = await fetch(`${apiUrl}/admin/export-tickets`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) throw new Error('Không thể xuất báo cáo.');
      const blob = await res.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'DKAL_BaoCao_DanhSachVe.csv';
      a.click();
      window.URL.revokeObjectURL(url);
    } catch (err) {
      alert(err.message);
    } finally {
      setExporting(false);
    }
  };

  // [DKAL-18] Tạo mới hoặc Cập nhật sự kiện
  const handleCreateEvent = async (e) => {
    e.preventDefault();
    setCreateMsg('');
    const statusLabels = {
      AVAILABLE: 'Đang mở bán',
      HOT: 'Đang bán chạy',
      ALMOST_FULL: 'Sắp hết vé',
      SOLD_OUT: 'Đã hết vé (Sold Out)',
    };
    try {
      if (editingId) {
        const res = await fetch(`${apiUrl}/admin/events/${editingId}`, {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            title: newEvent.title,
            description: newEvent.description,
            regionId: newEvent.regionId,
            categoryId: newEvent.categoryId,
            venue: newEvent.venue,
            eventDate: newEvent.eventDate,
            status: newEvent.status,
            statusLabel: statusLabels[newEvent.status] || 'Đang mở bán',
            imageUrl: newEvent.imageUrl,
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Cập nhật thất bại');
        setCreateMsg(`Đã cập nhật sự kiện ${editingId} thành công!`);
        setEditingId(null);
        setNewEvent(emptyForm);
      } else {
        const res = await fetch(`${apiUrl}/admin/events`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            title: newEvent.title,
            description: newEvent.description,
            regionId: newEvent.regionId,
            categoryId: newEvent.categoryId,
            venue: newEvent.venue,
            eventDate: newEvent.eventDate,
            imageUrl: newEvent.imageUrl,
            artists: newEvent.artists,
            zones: [
              { code: 'VIP', name: 'Hạng VIP Sát Sân Khấu', price: Number(newEvent.vipPrice), remaining: 60, color: '#10B981' },
              { code: 'GA', name: 'Vé Phổ Thông GA', price: Number(newEvent.gaPrice), remaining: 250, color: '#3B82F6' },
            ],
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Tạo sự kiện thất bại');
        setCreateMsg(`Đã tạo sự kiện thành công (${data.eventId})!`);
        setNewEvent(emptyForm);
      }
      onRefreshEvents();
      loadStats();
    } catch (err) {
      setCreateMsg('Lỗi: ' + err.message);
    }
  };

  const handleDeleteEvent = async (eventId) => {
    if (!window.confirm(`Xác nhận xóa sự kiện ${eventId}?`)) return;
    const res = await fetch(`${apiUrl}/admin/events/${eventId}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    });
    const data = await res.json();
    if (!res.ok) {
      alert(data.error || 'Không thể xóa sự kiện.');
      return;
    }
    onRefreshEvents();
    loadStats();
  };

  const maxRegionRev = Math.max(1, ...(stats?.byRegion?.map((r) => r.revenue) || [1]));

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      {/* Header Dashboard */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <button
            onClick={onBack}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-400 hover:text-emerald-400 mb-1"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> Quay lại Trang chủ
          </button>
          <h1 className="text-2xl font-extrabold text-white">
            {currentUser?.role === 'ADMIN' ? 'Admin Dashboard' : 'Organizer Dashboard'} • Quản Trị & Báo Cáo
          </h1>
        </div>

        <button
          onClick={handleExportCsv}
          disabled={exporting}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold text-xs shadow-lg shadow-emerald-500/20 transition self-start"
        >
          <Download className="w-4 h-4" />
          <span>{exporting ? 'Đang xuất file...' : 'Xuất báo cáo Excel / CSV (DKAL-50)'}</span>
        </button>
      </div>

      {/* Tabs điều hướng nội bộ */}
      <div className="flex flex-wrap gap-2 border-b border-slate-800 pb-3">
        {[
          { id: 'stats', label: 'Thống kê Doanh thu & Danh sách vé', icon: BarChart3 },
          { id: 'checkin', label: 'Quét mã QR Check-in tại cổng', icon: QrCode },
          { id: 'events', label: 'Quản lý Sự kiện (CRUD)', icon: PlusCircle },
        ].map((t) => {
          const Icon = t.icon;
          const active = activeTab === t.id;
          return (
            <button
              key={t.id}
              onClick={() => setActiveTab(t.id)}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition ${
                active
                  ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                  : 'bg-slate-900 text-slate-400 hover:text-white border border-slate-800'
              }`}
            >
              <Icon className="w-4 h-4" /> {t.label}
            </button>
          );
        })}
      </div>

      {/* ==================== TAB 1: THỐNG KÊ & DANH SÁCH VÉ ==================== */}
      {activeTab === 'stats' && stats && (
        <div className="space-y-6">
          {/* 4 thẻ KPI */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="p-5 rounded-2xl bg-slate-900 border border-slate-800">
              <div className="flex items-center justify-between text-slate-400 text-xs mb-2">
                <span>Tổng doanh thu</span>
                <DollarSign className="w-4 h-4 text-emerald-400" />
              </div>
              <p className="text-2xl font-extrabold text-emerald-400">
                {formatVND(stats.summary.totalRevenue)}
              </p>
            </div>
            <div className="p-5 rounded-2xl bg-slate-900 border border-slate-800">
              <div className="flex items-center justify-between text-slate-400 text-xs mb-2">
                <span>Đơn hàng thành công</span>
                <CheckCircle2 className="w-4 h-4 text-cyan-400" />
              </div>
              <p className="text-2xl font-extrabold text-white">{stats.summary.totalOrders}</p>
            </div>
            <div className="p-5 rounded-2xl bg-slate-900 border border-slate-800">
              <div className="flex items-center justify-between text-slate-400 text-xs mb-2">
                <span>Tổng vé QR phát hành</span>
                <Ticket className="w-4 h-4 text-violet-400" />
              </div>
              <p className="text-2xl font-extrabold text-white">{stats.summary.totalTickets}</p>
            </div>
            <div className="p-5 rounded-2xl bg-slate-900 border border-slate-800">
              <div className="flex items-center justify-between text-slate-400 text-xs mb-2">
                <span>Vé đã Check-in tại cổng</span>
                <Users className="w-4 h-4 text-amber-400" />
              </div>
              <p className="text-2xl font-extrabold text-amber-400">
                {stats.summary.checkedInTickets} / {stats.summary.totalTickets}
              </p>
            </div>
          </div>

          {/* Biểu đồ doanh thu theo khu vực */}
          <div className="p-5 rounded-2xl bg-slate-900 border border-slate-800 space-y-4">
            <h3 className="font-bold text-white text-sm flex items-center gap-2">
              <MapPin className="w-4 h-4 text-emerald-400" /> Doanh Thu Bán Vé Theo Khu Vực
            </h3>
            <div className="space-y-3">
              {stats.byRegion.map((r) => (
                <div key={r.regionId} className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="font-semibold text-slate-200">
                      {r.regionName} ({r.ordersCount} đơn)
                    </span>
                    <span className="font-bold text-emerald-400">{formatVND(r.revenue)}</span>
                  </div>
                  <div className="h-2.5 rounded-full bg-slate-950 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-cyan-400 transition-all duration-500"
                      style={{ width: `${Math.max(4, Math.round((r.revenue / maxRegionRev) * 100))}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Bảng danh sách vé & khách hàng */}
          <div className="rounded-2xl bg-slate-900 border border-slate-800 overflow-hidden">
            <div className="p-4 border-b border-slate-800 flex items-center justify-between">
              <h3 className="font-bold text-white text-sm">Danh Sách Vé Đã Bán & Khách Hàng</h3>
              <span className="text-xs text-slate-400">{stats.recentTickets.length} bản ghi gần nhất</span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-950 text-slate-400 uppercase">
                  <tr>
                    <th className="p-3">Mã QR</th>
                    <th className="p-3">Khách hàng</th>
                    <th className="p-3">Sự kiện & Khu vực</th>
                    <th className="p-3">Hạng vé</th>
                    <th className="p-3">Giá vé</th>
                    <th className="p-3">Trạng thái</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/80">
                  {stats.recentTickets.map((t) => (
                    <tr key={t.ticketCode} className="hover:bg-slate-800/40">
                      <td className="p-3 font-mono font-bold text-emerald-400">{t.ticketCode}</td>
                      <td className="p-3">
                        <p className="font-semibold text-white">{t.customerName}</p>
                        <p className="text-slate-400">{t.customerEmail}</p>
                      </td>
                      <td className="p-3">
                        <p className="text-slate-200 line-clamp-1 max-w-xs">{t.eventTitle}</p>
                        <p className="text-slate-400">{t.regionName}</p>
                      </td>
                      <td className="p-3 text-slate-300">{t.zoneName}</td>
                      <td className="p-3 font-bold text-emerald-400">{formatVND(t.price)}</td>
                      <td className="p-3">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            t.status === 'CHECKED_IN'
                              ? 'bg-amber-500/20 text-amber-300'
                              : 'bg-emerald-500/20 text-emerald-300'
                          }`}
                        >
                          {t.status === 'CHECKED_IN' ? 'Đã Check-in' : 'Hợp lệ'}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ==================== TAB 2: QUÉT MÃ QR CHECK-IN TẠI CỔNG ==================== */}
      {activeTab === 'checkin' && (
        <div className="max-w-xl mx-auto rounded-2xl bg-slate-900 border border-slate-800 p-6 space-y-5">
          <div className="text-center space-y-1">
            <QrCode className="w-10 h-10 text-emerald-400 mx-auto" />
            <h2 className="text-lg font-extrabold text-white">Soát Vé QR Check-in Tại Cổng</h2>
            <p className="text-xs text-slate-400">
              Nhập hoặc quét mã vé điện tử. Hệ thống tự động kiểm tra vé hợp lệ và chặn quét trùng 2 lần.
            </p>
          </div>

          <form onSubmit={handleCheckin} className="space-y-3">
            <input
              type="text"
              value={qrInput}
              onChange={(e) => setQrInput(e.target.value)}
              placeholder="Nhập mã vé (VD: DKAL-EVT01-DEMO01)..."
              className="w-full px-4 py-3 rounded-xl bg-slate-950 border border-slate-700 text-sm font-mono text-white focus:outline-none focus:border-emerald-500"
            />
            <div className="flex flex-wrap gap-2 text-[11px]">
              <span className="text-slate-500">Thử nhanh:</span>
              <button
                type="button"
                onClick={() => setQrInput('DKAL-EVT01-DEMO01')}
                className="px-2 py-0.5 rounded bg-slate-800 text-emerald-300 hover:bg-slate-700"
              >
                DKAL-EVT01-DEMO01 (Hợp lệ)
              </button>
              <button
                type="button"
                onClick={() => setQrInput('DKAL-EVT02-DEMO03')}
                className="px-2 py-0.5 rounded bg-slate-800 text-amber-300 hover:bg-slate-700"
              >
                DKAL-EVT02-DEMO03 (Đã quét)
              </button>
            </div>
            <button
              type="submit"
              className="w-full py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold text-sm transition"
            >
              Xác nhận Check-in vé
            </button>
          </form>

          {checkinResult && (
            <div
              className={`p-4 rounded-xl border flex items-start gap-3 ${
                checkinResult.ok
                  ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-200'
                  : 'bg-rose-500/15 border-rose-500/40 text-rose-200'
              }`}
            >
              {checkinResult.ok ? (
                <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
              ) : (
                <AlertTriangle className="w-5 h-5 text-rose-400 shrink-0 mt-0.5" />
              )}
              <div className="text-xs space-y-1">
                <p className="font-bold text-sm">{checkinResult.message}</p>
                {checkinResult.ticket && (
                  <p className="opacity-90">
                    Sự kiện: {checkinResult.ticket.eventTitle} • Hạng: {checkinResult.ticket.zoneName}
                  </p>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ==================== TAB 3: QUẢN LÝ SỰ KIỆN (CRUD) ==================== */}
      {activeTab === 'events' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Form thêm / sửa sự kiện */}
          <form
            onSubmit={handleCreateEvent}
            className="lg:col-span-5 rounded-2xl bg-slate-900 border border-slate-800 p-5 space-y-3"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-extrabold text-white text-sm">
                {editingId ? `Đang sửa sự kiện (${editingId})` : 'Thêm Sự Kiện Âm Nhạc Mới'}
              </h3>
              {editingId && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingId(null);
                    setNewEvent(emptyForm);
                  }}
                  className="inline-flex items-center gap-1 text-xs text-slate-400 hover:text-white"
                >
                  <X className="w-3.5 h-3.5" /> Hủy sửa
                </button>
              )}
            </div>
            {createMsg && (
              <div className="p-2.5 rounded-lg bg-emerald-500/15 border border-emerald-500/40 text-xs text-emerald-300">
                {createMsg}
              </div>
            )}

            {/* Upload ảnh bìa sự kiện từ máy tính */}
            <div className="space-y-2 p-3 rounded-xl bg-slate-950 border border-slate-800">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold text-slate-300">Ảnh bìa sự kiện (Upload từ máy)</span>
                <label className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 border border-emerald-500/40 text-[11px] font-bold cursor-pointer transition">
                  <Upload className="w-3.5 h-3.5" />
                  <span>{uploadingImg ? 'Đang tải lên...' : 'Chọn ảnh'}</span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleImageFileChange}
                    className="hidden"
                  />
                </label>
              </div>
              {newEvent.imageUrl && (
                <div className="relative h-28 rounded-lg overflow-hidden border border-slate-800">
                  <img
                    src={newEvent.imageUrl}
                    alt="Xem trước ảnh bìa"
                    className="w-full h-full object-cover"
                  />
                  <button
                    type="button"
                    onClick={() => setNewEvent({ ...newEvent, imageUrl: '' })}
                    className="absolute top-1.5 right-1.5 p-1 rounded bg-slate-950/80 text-slate-300 hover:text-white"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
              <input
                type="text"
                value={newEvent.imageUrl}
                onChange={(e) => setNewEvent({ ...newEvent, imageUrl: e.target.value })}
                placeholder="Hoặc dán link ảnh (https://...)"
                className="w-full px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-[11px] text-slate-300"
              />
            </div>

            <input
              type="text"
              required
              value={newEvent.title}
              onChange={(e) => setNewEvent({ ...newEvent, title: e.target.value })}
              placeholder="Tên sự kiện âm nhạc..."
              className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white"
            />
            <textarea
              rows={2}
              value={newEvent.description}
              onChange={(e) => setNewEvent({ ...newEvent, description: e.target.value })}
              placeholder="Mô tả ngắn chương trình..."
              className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white"
            />
            <div className="grid grid-cols-2 gap-2">
              <select
                value={newEvent.regionId}
                onChange={(e) => setNewEvent({ ...newEvent, regionId: e.target.value })}
                className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white"
              >
                {regions.filter((r) => r.id !== 'ALL').map((r) => (
                  <option key={r.id} value={r.id}>{r.name}</option>
                ))}
              </select>
              <select
                value={newEvent.categoryId}
                onChange={(e) => setNewEvent({ ...newEvent, categoryId: e.target.value })}
                className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white"
              >
                {categories.filter((c) => c.id !== 'ALL').map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
            </div>
            <input
              type="text"
              required
              value={newEvent.venue}
              onChange={(e) => setNewEvent({ ...newEvent, venue: e.target.value })}
              placeholder="Địa điểm tổ chức..."
              className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white"
            />
            <input
              type="datetime-local"
              required
              value={newEvent.eventDate}
              onChange={(e) => setNewEvent({ ...newEvent, eventDate: e.target.value })}
              className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white"
            />
            {editingId ? (
              <select
                value={newEvent.status}
                onChange={(e) => setNewEvent({ ...newEvent, status: e.target.value })}
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white"
              >
                <option value="AVAILABLE">Trạng thái: Đang mở bán</option>
                <option value="HOT">Trạng thái: Đang bán chạy</option>
                <option value="ALMOST_FULL">Trạng thái: Sắp hết vé</option>
                <option value="SOLD_OUT">Trạng thái: Đã hết vé (Sold Out)</option>
              </select>
            ) : (
              <>
                <input
                  type="text"
                  value={newEvent.artists}
                  onChange={(e) => setNewEvent({ ...newEvent, artists: e.target.value })}
                  placeholder="Nghệ sĩ (cách nhau dấu phẩy, VD: Sơn Tùng, Mỹ Tâm)"
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white"
                />
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="text-[11px] text-slate-400">Giá vé VIP (VNĐ)</label>
                    <input
                      type="number"
                      value={newEvent.vipPrice}
                      onChange={(e) => setNewEvent({ ...newEvent, vipPrice: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] text-slate-400">Giá vé GA (VNĐ)</label>
                    <input
                      type="number"
                      value={newEvent.gaPrice}
                      onChange={(e) => setNewEvent({ ...newEvent, gaPrice: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white"
                    />
                  </div>
                </div>
              </>
            )}
            <button
              type="submit"
              disabled={uploadingImg}
              className="w-full py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-60 text-slate-950 font-extrabold text-xs transition"
            >
              {editingId ? 'Lưu cập nhật sự kiện' : '+ Lưu sự kiện vào SQL Server'}
            </button>
          </form>

          {/* Danh sách sự kiện hiện có */}
          <div className="lg:col-span-7 rounded-2xl bg-slate-900 border border-slate-800 overflow-hidden">
            <div className="p-4 border-b border-slate-800">
              <h3 className="font-bold text-white text-sm">Danh Sách Sự Kiện ({events.length})</h3>
            </div>
            <div className="divide-y divide-slate-800/80 max-h-[600px] overflow-y-auto">
              {events.map((ev) => (
                <div key={ev.id} className="p-4 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <img
                      src={ev.image}
                      alt={ev.title}
                      className="w-14 h-12 rounded-lg object-cover border border-slate-800 shrink-0"
                    />
                    <div className="min-w-0">
                      <span className="text-[11px] font-mono text-emerald-400 font-bold">{ev.id}</span>
                      <p className="text-sm font-bold text-white truncate">{ev.title}</p>
                      <p className="text-xs text-slate-400">
                        {ev.regionName} • {ev.dateDisplay} • Từ {formatVND(ev.minPrice)}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      onClick={() => startEditEvent(ev)}
                      title="Sửa sự kiện"
                      className="p-2 rounded-lg bg-slate-800 hover:bg-emerald-500/20 text-slate-300 hover:text-emerald-400 transition"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                    {currentUser?.role === 'ADMIN' && (
                      <button
                        onClick={() => handleDeleteEvent(ev.id)}
                        title="Xóa sự kiện"
                        className="p-2 rounded-lg bg-slate-800 hover:bg-rose-500/20 text-slate-400 hover:text-rose-400 transition"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
