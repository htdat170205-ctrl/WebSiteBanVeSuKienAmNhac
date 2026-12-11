import React from 'react';
import { ShieldCheck, Calendar, Users, ArrowLeft } from 'lucide-react';

export default function RoleDashboard({ user, activeView, onBackHome }) {
  if (!user || activeView === 'home') return null;

  const isAdmin = activeView === 'admin' && user.role === 'Admin';
  const isOrganizer = activeView === 'organizer' && (user.role === 'Organizer' || user.role === 'Admin');

  if (!isAdmin && !isOrganizer) {
    return (
      <div className="mx-auto my-10 max-w-3xl rounded-2xl border border-rose-500/30 bg-rose-500/10 p-6 text-center text-white">
        <p className="text-base font-semibold text-rose-300">Bạn không có quyền truy cập trang này.</p>
        <button
          onClick={onBackHome}
          className="mt-4 inline-flex items-center gap-2 rounded-xl bg-white/10 px-4 py-2 text-sm hover:bg-white/20"
        >
          <ArrowLeft className="h-4 w-4" /> Quay lại trang chủ
        </button>
      </div>
    );
  }

  return (
    <div className="mx-auto my-8 max-w-5xl px-4 text-white">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-white/10 bg-white/5 p-6">
        <div className="flex items-center gap-3">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-emerald-500/20 text-emerald-400">
            {isAdmin ? <ShieldCheck className="h-6 w-6" /> : <Calendar className="h-6 w-6" />}
          </div>
          <div>
            <h1 className="text-xl font-bold">
              {isAdmin ? 'Bảng điều khiển Admin (/admin)' : 'Không gian Organizer (/organizer)'}
            </h1>
            <p className="text-sm text-slate-400">
              Xin chào <span className="font-medium text-white">{user.fullName}</span> • Vai trò:{' '}
              <span className="font-semibold text-emerald-400">{user.role}</span>
            </p>
          </div>
        </div>
        <button
          onClick={onBackHome}
          className="inline-flex items-center gap-2 rounded-xl border border-white/10 bg-white/5 px-4 py-2 text-sm font-medium hover:bg-white/10"
        >
          <ArrowLeft className="h-4 w-4" /> Xem trang bán vé
        </button>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        {isAdmin ? (
          <>
            <div className="rounded-2xl border border-white/10 bg-white/5 p-5">
              <div className="mb-2 flex items-center gap-2 text-emerald-400">
                <Users className="h-5 w-5" />
                <h2 className="font-semibold">Quản lý người dùng & phân quyền</h2>
              </div>
              <p className="text-sm text-slate-400">
                Kiểm duyệt tài khoản User, cấp quyền Organizer và giám sát toàn bộ hệ thống.
              </p>
            </div>
            <div className="rounded-2xl border border-white/10 bg-white/5 p-5">
              <div className="mb-2 flex items-center gap-2 text-amber-400">
                <ShieldCheck className="h-5 w-5" />
                <h2 className="font-semibold">Phê duyệt sự kiện</h2>
              </div>
              <p className="text-sm text-slate-400">
                Duyệt các sự kiện âm nhạc mới từ Organizer trước khi mở bán vé công khai.
              </p>
            </div>
          </>
        ) : (
          <>
            <div className="rounded-2xl border border-white/10 bg-white/5 p-5">
              <div className="mb-2 flex items-center gap-2 text-emerald-400">
                <Calendar className="h-5 w-5" />
                <h2 className="font-semibold">Quản lý sự kiện của tôi</h2>
              </div>
              <p className="text-sm text-slate-400">
                Tạo mới, chỉnh sửa thông tin show diễn, hạng vé (Zone) và giá vé.
              </p>
            </div>
            <div className="rounded-2xl border border-white/10 bg-white/5 p-5">
              <div className="mb-2 flex items-center gap-2 text-sky-400">
                <Users className="h-5 w-5" />
                <h2 className="font-semibold">Thống kê & Check-in</h2>
              </div>
              <p className="text-sm text-slate-400">
                Theo dõi số lượng vé đã bán theo từng khu vực và quét mã QR check-in.
              </p>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
