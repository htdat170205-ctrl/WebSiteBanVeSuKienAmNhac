import React, { useState } from 'react';
import { X, User, Shield, Mail, Lock, Phone, MapPin, LogOut, CheckCircle2 } from 'lucide-react';

// [DKAL-16] Đăng ký/Đăng nhập & [DKAL-55] Hồ sơ cá nhân + Phân quyền 3 vai trò (USER / ORGANIZER / ADMIN)
export default function AuthProfileModal({
  mode, // 'login' | 'register' | 'profile'
  onClose,
  apiUrl,
  regions,
  currentUser,
  token,
  onAuthSuccess,
  onLogout,
}) {
  const [tab, setTab] = useState(mode || 'login');
  const [fullName, setFullName] = useState(currentUser?.fullName || '');
  const [email, setEmail] = useState(currentUser?.email || '');
  const [phone, setPhone] = useState(currentUser?.phone || '');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState(currentUser?.role || 'USER');
  const [regionId, setRegionId] = useState(currentUser?.regionId || 'HCM');
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [loading, setLoading] = useState(false);

  const quickLogin = (demoEmail) => {
    setEmail(demoEmail);
    setPassword('123456');
    setError('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSuccessMsg('');
    setLoading(true);
    try {
      if (tab === 'login') {
        const res = await fetch(`${apiUrl}/auth/login`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email, password }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Đăng nhập thất bại');
        onAuthSuccess(data.token, data.user);
        onClose();
      } else if (tab === 'register') {
        const res = await fetch(`${apiUrl}/auth/register`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ fullName, email, phone, password, role, regionId }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Đăng ký thất bại');
        onAuthSuccess(data.token, data.user);
        onClose();
      } else if (tab === 'profile') {
        const res = await fetch(`${apiUrl}/auth/profile`, {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ fullName, phone, regionId, newPassword: password }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Cập nhật hồ sơ thất bại');
        onAuthSuccess(data.token, data.user);
        setPassword('');
        setSuccessMsg('Đã cập nhật hồ sơ cá nhân thành công!');
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const roleBadge = (r) => {
    if (r === 'ADMIN') return 'bg-rose-500/20 text-rose-300 border-rose-500/40';
    if (r === 'ORGANIZER') return 'bg-violet-500/20 text-violet-300 border-violet-500/40';
    return 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40';
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-slate-900 border border-slate-700 rounded-2xl max-w-md w-full overflow-hidden shadow-2xl">
        {/* Header */}
        <div className="p-4 border-b border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <User className="w-5 h-5 text-emerald-400" />
            <h3 className="font-extrabold text-white">
              {tab === 'profile'
                ? 'Hồ Sơ Cá Nhân & Phân Quyền'
                : tab === 'login'
                ? 'Đăng Nhập DKAL Ticket'
                : 'Đăng Ký Tài Khoản Mới'}
            </h3>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg bg-slate-800 text-slate-400 hover:text-white"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Tab chuyển đổi Đăng nhập / Đăng ký */}
        {tab !== 'profile' && (
          <div className="grid grid-cols-2 border-b border-slate-800 text-xs font-bold">
            <button
              type="button"
              onClick={() => {
                setTab('login');
                setError('');
              }}
              className={`py-3 transition ${
                tab === 'login'
                  ? 'text-emerald-400 border-b-2 border-emerald-400 bg-emerald-500/5'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              Đăng nhập
            </button>
            <button
              type="button"
              onClick={() => {
                setTab('register');
                setError('');
              }}
              className={`py-3 transition ${
                tab === 'register'
                  ? 'text-emerald-400 border-b-2 border-emerald-400 bg-emerald-500/5'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              Đăng ký
            </button>
          </div>
        )}

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          {/* Gợi ý tài khoản test nhanh 3 vai trò RBAC */}
          {tab === 'login' && (
            <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 space-y-2">
              <p className="text-[11px] font-semibold text-slate-400">
                Chọn nhanh tài khoản mẫu 3 vai trò (Mật khẩu: <code className="text-emerald-400">123456</code>):
              </p>
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => quickLogin('user@dkalticket.vn')}
                  className="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 hover:bg-emerald-500/25"
                >
                  User (Khách)
                </button>
                <button
                  type="button"
                  onClick={() => quickLogin('organizer@dkalticket.vn')}
                  className="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-violet-500/15 text-violet-300 border border-violet-500/30 hover:bg-violet-500/25"
                >
                  Organizer (BTC)
                </button>
                <button
                  type="button"
                  onClick={() => quickLogin('admin@dkalticket.vn')}
                  className="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-rose-500/15 text-rose-300 border border-rose-500/30 hover:bg-rose-500/25"
                >
                  Admin
                </button>
              </div>
            </div>
          )}

          {/* Hiển thị vai trò & quyền hiện tại ở tab Hồ sơ */}
          {tab === 'profile' && currentUser && (
            <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 flex items-center justify-between">
              <div>
                <p className="text-xs text-slate-400">Vai trò hệ thống (RBAC)</p>
                <span
                  className={`inline-flex items-center gap-1 mt-1 px-2.5 py-0.5 rounded-full text-xs font-bold border ${roleBadge(
                    currentUser.role
                  )}`}
                >
                  <Shield className="w-3.5 h-3.5" /> {currentUser.role}
                </span>
              </div>
              <button
                type="button"
                onClick={() => {
                  onLogout();
                  onClose();
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-slate-800 hover:bg-rose-500/20 hover:text-rose-300 text-slate-300 transition"
              >
                <LogOut className="w-3.5 h-3.5" /> Đăng xuất
              </button>
            </div>
          )}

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

          {(tab === 'register' || tab === 'profile') && (
            <div>
              <label className="text-xs font-semibold text-slate-400 block mb-1">Họ và tên</label>
              <div className="relative">
                <User className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Trần Tuấn Lộc"
                  className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white focus:outline-none focus:border-emerald-500"
                />
              </div>
            </div>
          )}

          <div>
            <label className="text-xs font-semibold text-slate-400 block mb-1">Email</label>
            <div className="relative">
              <Mail className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="email"
                required
                disabled={tab === 'profile'}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="email@dkalticket.vn"
                className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white disabled:opacity-60 focus:outline-none focus:border-emerald-500"
              />
            </div>
          </div>

          {(tab === 'register' || tab === 'profile') && (
            <div className="grid grid-cols-2 gap-3">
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
                <label className="text-xs font-semibold text-slate-400 block mb-1">Khu vực ưu tiên</label>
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
                          {r.shortName}
                        </option>
                      ))}
                  </select>
                </div>
              </div>
            </div>
          )}

          {tab === 'register' && (
            <div>
              <label className="text-xs font-semibold text-slate-400 block mb-1">Loại tài khoản</label>
              <select
                value={role}
                onChange={(e) => setRole(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white focus:outline-none focus:border-emerald-500"
              >
                <option value="USER" className="bg-slate-900">Khách hàng mua vé (USER)</option>
                <option value="ORGANIZER" className="bg-slate-900">Ban tổ chức sự kiện (ORGANIZER)</option>
              </select>
            </div>
          )}

          <div>
            <label className="text-xs font-semibold text-slate-400 block mb-1">
              {tab === 'profile' ? 'Đổi mật khẩu mới (để trống nếu giữ nguyên)' : 'Mật khẩu'}
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="password"
                required={tab !== 'profile'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••"
                className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white focus:outline-none focus:border-emerald-500"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-60 text-slate-950 font-extrabold text-sm transition"
          >
            {loading
              ? 'Đang xử lý...'
              : tab === 'login'
              ? 'Đăng nhập ngay'
              : tab === 'register'
              ? 'Tạo tài khoản'
              : 'Lưu thay đổi hồ sơ'}
          </button>
        </form>
      </div>
    </div>
  );
}
