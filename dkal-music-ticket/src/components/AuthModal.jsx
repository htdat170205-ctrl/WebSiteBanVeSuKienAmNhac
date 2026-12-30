import React, { useState } from 'react';
import { X, Mail, Lock, User, ShieldCheck, AlertCircle, LogIn } from 'lucide-react';

const API = 'http://localhost:5000/api';

export default function AuthModal({ isOpen, onClose, onAuthSuccess }) {
  const [mode, setMode] = useState('login'); // 'login' | 'register'
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  if (!isOpen) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const endpoint = mode === 'login' ? `${API}/auth/login` : `${API}/auth/register`;
      const payload = mode === 'login' ? { email, password } : { fullName, email, password };
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Có lỗi xảy ra, vui lòng thử lại.');
      } else {
        onAuthSuccess(data);
        onClose();
      }
    } catch {
      setError('Không thể kết nối máy chủ xác thực (localhost:5000).');
    } finally {
      setLoading(false);
    }
  };

  const handleOAuthGoogle = async () => {
    setError('');
    setLoading(true);
    try {
      const res = await fetch(`${API}/auth/oauth`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: 'google.user@dkal.vn',
          fullName: 'Google OAuth User',
          provider: 'google',
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Đăng nhập OAuth thất bại.');
      } else {
        onAuthSuccess(data);
        onClose();
      }
    } catch {
      setError('Không thể kết nối máy chủ xác thực.');
    } finally {
      setLoading(false);
    }
  };

  const fillDemo = (demoEmail) => {
    setMode('login');
    setEmail(demoEmail);
    setPassword('123456');
    setError('');
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
      <div className="relative w-full max-w-md rounded-2xl border border-white/10 bg-[#12121A] p-6 text-white shadow-2xl">
        <button
          onClick={onClose}
          className="absolute right-4 top-4 rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white"
          aria-label="Đóng"
        >
          <X className="h-5 w-5" />
        </button>

        <div className="mb-5 flex items-center gap-2.5">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500/20 text-emerald-400">
            <ShieldCheck className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-lg font-bold">
              {mode === 'login' ? 'Đăng nhập tài khoản' : 'Đăng ký tài khoản mới'}
            </h2>
            <p className="text-xs text-slate-400">Bảo mật JWT / OAuth • Phân quyền User / Organizer / Admin</p>
          </div>
        </div>

        {/* Tabs */}
        <div className="mb-5 grid grid-cols-2 rounded-xl bg-white/5 p-1">
          <button
            type="button"
            onClick={() => { setMode('login'); setError(''); }}
            className={`rounded-lg py-2 text-sm font-medium transition ${
              mode === 'login' ? 'bg-emerald-500 text-slate-950' : 'text-slate-300 hover:text-white'
            }`}
          >
            Đăng nhập
          </button>
          <button
            type="button"
            onClick={() => { setMode('register'); setError(''); }}
            className={`rounded-lg py-2 text-sm font-medium transition ${
              mode === 'register' ? 'bg-emerald-500 text-slate-950' : 'text-slate-300 hover:text-white'
            }`}
          >
            Đăng ký
          </button>
        </div>

        {error && (
          <div className="mb-4 flex items-center gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2.5 text-xs text-rose-300">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-3.5">
          {mode === 'register' && (
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-300">Họ và tên</label>
              <div className="relative">
                <User className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Nguyễn Đăng Khoa"
                  className="w-full rounded-xl border border-white/10 bg-white/5 py-2 pl-9 pr-3 text-sm text-white placeholder-slate-500 focus:border-emerald-500 focus:outline-none"
                />
              </div>
            </div>
          )}

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-300">Email</label>
            <div className="relative">
              <Mail className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="email@example.com"
                className="w-full rounded-xl border border-white/10 bg-white/5 py-2 pl-9 pr-3 text-sm text-white placeholder-slate-500 focus:border-emerald-500 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-300">Mật khẩu</label>
            <div className="relative">
              <Lock className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <input
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Tối thiểu 6 ký tự"
                className="w-full rounded-xl border border-white/10 bg-white/5 py-2 pl-9 pr-3 text-sm text-white placeholder-slate-500 focus:border-emerald-500 focus:outline-none"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 py-2.5 text-sm font-semibold text-slate-950 transition hover:bg-emerald-400 disabled:opacity-60"
          >
            <LogIn className="h-4 w-4" />
            {loading ? 'Đang xử lý...' : mode === 'login' ? 'Đăng nhập' : 'Đăng ký (Vai trò User)'}
          </button>
        </form>

        <div className="my-4 flex items-center gap-3 text-xs text-slate-500">
          <div className="h-px flex-1 bg-white/10" />
          <span>hoặc</span>
          <div className="h-px flex-1 bg-white/10" />
        </div>

        <button
          type="button"
          onClick={handleOAuthGoogle}
          disabled={loading}
          className="flex w-full items-center justify-center gap-2 rounded-xl border border-white/10 bg-white/5 py-2.5 text-sm font-medium text-white transition hover:bg-white/10"
        >
          Tiếp tục với Google (OAuth)
        </button>

        <div className="mt-4 rounded-xl border border-white/10 bg-white/5 p-3">
          <p className="mb-2 text-[11px] font-medium text-slate-400">Tài khoản demo (mật khẩu: 123456):</p>
          <div className="flex flex-wrap gap-1.5">
            <button type="button" onClick={() => fillDemo('user@dkal.vn')} className="rounded-lg bg-sky-500/20 px-2.5 py-1 text-xs text-sky-300 hover:bg-sky-500/30">
              User
            </button>
            <button type="button" onClick={() => fillDemo('organizer@dkal.vn')} className="rounded-lg bg-amber-500/20 px-2.5 py-1 text-xs text-amber-300 hover:bg-amber-500/30">
              Organizer
            </button>
            <button type="button" onClick={() => fillDemo('admin@dkal.vn')} className="rounded-lg bg-rose-500/20 px-2.5 py-1 text-xs text-rose-300 hover:bg-rose-500/30">
              Admin
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
