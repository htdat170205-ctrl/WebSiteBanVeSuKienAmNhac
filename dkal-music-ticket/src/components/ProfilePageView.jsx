import React, { useState } from 'react';
import {
  ArrowLeft,
  User,
  Shield,
  Mail,
  Phone,
  MapPin,
  Lock,
  CheckCircle2,
  XCircle,
  LogOut,
  Ticket,
  LayoutDashboard,
  QrCode,
  Sparkles,
} from 'lucide-react';

// [DKAL-55] Trang hồ sơ cá nhân & phân quyền giao diện cho 3 vai trò (USER / ORGANIZER / ADMIN)
export default function ProfilePageView({
  apiUrl,
  token,
  currentUser,
  regions,
  onAuthSuccess,
  onLogout,
  onBack,
  onGoMyTickets,
  onGoAdmin,
}) {
  const [fullName, setFullName] = useState(currentUser?.fullName || '');
  const [phone, setPhone] = useState(currentUser?.phone || '');
  const [regionId, setRegionId] = useState(currentUser?.regionId || 'HCM');
  const [newPassword, setNewPassword] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const role = currentUser?.role || 'USER';
  const isOrganizerOrAdmin = role === 'ORGANIZER' || role === 'ADMIN';
  const isAdmin = role === 'ADMIN';

  const roleMeta = {
    ADMIN: {
      title: 'Quản trị viên hệ thống (ADMIN)',
      badge: 'bg-rose-500/20 text-rose-300 border-rose-500/40',
      desc: 'Toàn quyền quản lý sự kiện (Thêm / Sửa / Xóa), upload ảnh, check-in QR, thống kê doanh thu và xuất báo cáo Excel/CSV.',
    },
    ORGANIZER: {
      title: 'Ban tổ chức sự kiện (ORGANIZER)',
      badge: 'bg-violet-500/20 text-violet-300 border-violet-500/40',
      desc: 'Được truy cập Organizer Dashboard để tạo/sửa sự kiện, upload ảnh bìa, quét mã QR check-in và xuất báo cáo vé.',
    },
    USER: {
      title: 'Khách hàng mua vé (USER)',
      badge: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40',
      desc: 'Xem & lọc sự kiện theo khu vực, chọn chỗ trên sơ đồ sân khấu, giữ vé 10 phút, thanh toán & tải vé QR.',
    },
  }[role];

  const permissions = [
    {
      name: 'Xem danh sách, lọc khu vực & Sơ đồ sân khấu (Zone Map)',
      allowed: true,
      roles: 'USER • ORGANIZER • ADMIN',
    },
    {
      name: 'Đặt vé giữ chỗ 10 phút, Thanh toán VNPay/MoMo & Tải vé QR',
      allowed: true,
      roles: 'USER • ORGANIZER • ADMIN',
    },
    {
      name: 'Cập nhật hồ sơ cá nhân & đổi mật khẩu',
      allowed: true,
      roles: 'USER • ORGANIZER • ADMIN',
    },
    {
      name: 'Truy cập Dashboard, Tạo/Sửa sự kiện & Upload ảnh bìa',
      allowed: isOrganizerOrAdmin,
      roles: 'ORGANIZER • ADMIN',
    },
    {
      name: 'Quét mã QR Check-in tại cổng & Xuất báo cáo Excel/CSV',
      allowed: isOrganizerOrAdmin,
      roles: 'ORGANIZER • ADMIN',
    },
    {
      name: 'Xóa sự kiện & Toàn quyền quản trị hệ thống',
      allowed: isAdmin,
      roles: 'CHỈ ADMIN',
    },
  ];

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    setError('');
    setSuccessMsg('');
    setSaving(true);
    try {
      const res = await fetch(`${apiUrl}/auth/profile`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ fullName, phone, regionId, newPassword }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Cập nhật hồ sơ thất bại');
      onAuthSuccess(data.token, data.user);
      setNewPassword('');
      setSuccessMsg('Đã lưu thông tin hồ sơ cá nhân vào SQL Server thành công!');
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      {/* Đầu trang */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <button
            onClick={onBack}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-400 hover:text-emerald-400 mb-1"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> Quay lại Trang chủ
          </button>
          <h1 className="text-2xl font-extrabold text-white flex items-center gap-2">
            <User className="w-6 h-6 text-emerald-400" /> Hồ Sơ Cá Nhân & Phân Quyền Giao Diện
          </h1>
        </div>

        <button
          onClick={onLogout}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold bg-slate-800 hover:bg-rose-500/20 hover:text-rose-300 text-slate-300 border border-slate-700 transition"
        >
          <LogOut className="w-4 h-4" /> Đăng xuất tài khoản
        </button>
      </div>

      {/* Thẻ tổng quan tài khoản & vai trò */}
      <div className="rounded-2xl bg-gradient-to-r from-slate-900 via-slate-900 to-emerald-950/30 border border-slate-800 p-6 flex flex-col md:flex-row md:items-center justify-between gap-5">
        <div className="flex items-center gap-4">
          <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-emerald-400 to-cyan-500 text-slate-950 font-extrabold text-2xl flex items-center justify-center shadow-lg shadow-emerald-500/20 shrink-0">
            {currentUser?.fullName?.charAt(0)?.toUpperCase() || 'U'}
          </div>
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-xl font-extrabold text-white">{currentUser?.fullName}</h2>
              <span
                className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold border ${roleMeta.badge}`}
              >
                <Shield className="w-3.5 h-3.5" /> {role}
              </span>
            </div>
            <p className="text-xs text-slate-400">{currentUser?.email}</p>
            <p className="text-xs text-slate-300 max-w-xl">{roleMeta.desc}</p>
          </div>
        </div>

        {/* Lối tắt theo phân quyền giao diện */}
        <div className="flex flex-wrap gap-2 shrink-0">
          <button
            onClick={onGoMyTickets}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-bold bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border border-emerald-500/30 transition"
          >
            <QrCode className="w-4 h-4" /> Mở Vé của tôi
          </button>
          {isOrganizerOrAdmin && (
            <button
              onClick={onGoAdmin}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-bold bg-violet-500 hover:bg-violet-400 text-white shadow-md shadow-violet-500/20 transition"
            >
              <LayoutDashboard className="w-4 h-4" /> Mở {isAdmin ? 'Admin' : 'Organizer'} Dashboard
            </button>
          )}
        </div>
      </div>

      {/* 2 cột: Trái (Cập nhật hồ sơ) — Phải (Ma trận phân quyền giao diện RBAC) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Cột trái: Form cập nhật thông tin cá nhân */}
        <form
          onSubmit={handleSaveProfile}
          className="lg:col-span-6 rounded-2xl bg-slate-900 border border-slate-800 p-6 space-y-4"
        >
          <h3 className="text-base font-extrabold text-white flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-emerald-400" /> Thông Tin Tài Khoản
          </h3>

          {error && (
            <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/40 text-xs text-rose-300">
              {error}
            </div>
          )}
          {successMsg && (
            <div className="p-3 rounded-xl bg-emerald-500/15 border border-emerald-500/40 text-xs text-emerald-300 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" /> {successMsg}
            </div>
          )}

          <div>
            <label className="text-xs font-semibold text-slate-400 block mb-1">Họ và tên</label>
            <div className="relative">
              <User className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white focus:outline-none focus:border-emerald-500"
              />
            </div>
          </div>

          <div>
            <label className="text-xs font-semibold text-slate-400 block mb-1">
              Email đăng nhập (không thể thay đổi)
            </label>
            <div className="relative">
              <Mail className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="email"
                disabled
                value={currentUser?.email || ''}
                className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-slate-950/60 border border-slate-800 text-sm text-slate-400 cursor-not-allowed"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-semibold text-slate-400 block mb-1">Số điện thoại</label>
              <div className="relative">
                <Phone className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="0901..."
                  className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white focus:outline-none focus:border-emerald-500"
                />
              </div>
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-400 block mb-1">Khu vực sự kiện ưu tiên</label>
              <div className="relative">
                <MapPin className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                <select
                  value={regionId}
                  onChange={(e) => setRegionId(e.target.value)}
                  className="w-full pl-9 pr-2 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white focus:outline-none focus:border-emerald-500"
                >
                  {regions
                    .filter((r) => r.id !== 'ALL')
                    .map((r) => (
                      <option key={r.id} value={r.id} className="bg-slate-900">
                        {r.name}
                      </option>
                    ))}
                </select>
              </div>
            </div>
          </div>

          <div>
            <label className="text-xs font-semibold text-slate-400 block mb-1">
              Đổi mật khẩu mới (để trống nếu giữ nguyên mật khẩu hiện tại)
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Nhập mật khẩu mới..."
                className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white focus:outline-none focus:border-emerald-500"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={saving}
            className="w-full py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-60 text-slate-950 font-extrabold text-sm shadow-lg shadow-emerald-500/15 transition"
          >
            {saving ? 'Đang lưu thay đổi...' : 'Lưu cập nhật hồ sơ cá nhân'}
          </button>
        </form>

        {/* Cột phải: Bảng phân quyền giao diện RBAC (3 vai trò) */}
        <div className="lg:col-span-6 rounded-2xl bg-slate-900 border border-slate-800 p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-extrabold text-white flex items-center gap-2">
              <Shield className="w-4 h-4 text-emerald-400" /> Quyền Truy Cập Giao Diện (RBAC)
            </h3>
            <span className="text-xs text-slate-400">Vai trò: <strong className="text-white">{role}</strong></span>
          </div>

          <p className="text-xs text-slate-400">
            Hệ thống tự động ẩn/hiện menu và kiểm soát quyền truy cập API theo đúng 3 vai trò: <strong>USER</strong>, <strong>ORGANIZER</strong> và <strong>ADMIN</strong>.
          </p>

          <div className="divide-y divide-slate-800/80 rounded-xl bg-slate-950 border border-slate-800 overflow-hidden">
            {permissions.map((perm, idx) => (
              <div key={idx} className="p-3.5 flex items-start justify-between gap-3">
                <div className="space-y-0.5">
                  <p className={`text-xs font-semibold ${perm.allowed ? 'text-white' : 'text-slate-500'}`}>
                    {perm.name}
                  </p>
                  <p className="text-[10px] text-slate-500">{perm.roles}</p>
                </div>
                {perm.allowed ? (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 shrink-0">
                    <CheckCircle2 className="w-3 h-3" /> Được phép
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-800 text-slate-400 border border-slate-700 shrink-0">
                    <XCircle className="w-3 h-3" /> Bị khóa
                  </span>
                )}
              </div>
            ))}
          </div>

          <div className="p-3.5 rounded-xl bg-slate-950/80 border border-slate-800 flex items-center gap-3 text-xs text-slate-400">
            <Ticket className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>
              Muốn thử phân quyền giao diện vai trò khác? Bấm <strong>Đăng xuất</strong> và chọn nhanh tài khoản <strong>User / Organizer / Admin</strong> trên màn hình Đăng nhập.
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
