import React, { useState, useMemo, useEffect } from 'react';
import {
  ArrowLeft,
  Calendar,
  MapPin,
  Mic2,
  Ticket,
  ShieldCheck,
  Clock,
  Lock,
  CheckCircle2,
  Minus,
  Plus,
  Filter,
  Info,
} from 'lucide-react';

const formatVND = (amount) => new Intl.NumberFormat('vi-VN').format(amount || 0) + 'đ';

// [DKAL-12] Xem chi tiết sự kiện & sơ đồ khu vực vé (lineup, bảng giá từng hạng vé, hover/tap zone map)
// [DKAL-26] Trang chi tiết sự kiện
// [DKAL-49] Giao diện bộ lọc & sơ đồ khu vực vé (Zone Map) tương tác
// [DKAL-62] Fix lỗi màu sắc & khóa cứng khu vực vé đã bán hết (Sold Out) không cho bấm chọn
export default function EventDetailView({
  event,
  onBack,
  onStartBooking,
  currentUser,
  onOpenAuth,
  loadingHold,
}) {
  const zones = useMemo(() => event?.zones || [], [event?.zones]);
  const artists = useMemo(() => event?.artists || [], [event?.artists]);

  const firstAvailable = useMemo(() => zones.find((z) => z.remaining > 0) || null, [zones]);
  const [selectedZone, setSelectedZone] = useState(firstAvailable);
  const [hoveredZone, setHoveredZone] = useState(null);
  const [quantity, setQuantity] = useState(1);
  // [DKAL-49] Bộ lọc khu vực vé theo trạng thái & sắp xếp theo giá
  const [zoneStatusFilter, setZoneStatusFilter] = useState('ALL'); // ALL | AVAILABLE | ALMOST_FULL | SOLD_OUT
  const [zoneSortOrder, setZoneSortOrder] = useState('DEFAULT'); // DEFAULT | PRICE_ASC | PRICE_DESC

  useEffect(() => {
    setSelectedZone(zones.find((z) => z.remaining > 0) || null);
    setHoveredZone(null);
    setQuantity(1);
  }, [event?.id, zones]);

  const filteredZones = useMemo(() => {
    let list = [...zones];
    if (zoneStatusFilter === 'AVAILABLE') list = list.filter((z) => z.remaining > 15);
    else if (zoneStatusFilter === 'ALMOST_FULL') list = list.filter((z) => z.remaining > 0 && z.remaining <= 15);
    else if (zoneStatusFilter === 'SOLD_OUT') list = list.filter((z) => z.remaining <= 0);

    if (zoneSortOrder === 'PRICE_ASC') list.sort((a, b) => a.price - b.price);
    else if (zoneSortOrder === 'PRICE_DESC') list.sort((a, b) => b.price - a.price);
    return list;
  }, [zones, zoneStatusFilter, zoneSortOrder]);

  const getZoneStatus = (zone) => {
    // [DKAL-62] Màu sắc xám tối + khóa cứng khu vực Sold Out để phân biệt rõ và không thể bấm chọn
    if (zone.remaining <= 0) {
      return {
        label: 'Hết vé (Sold Out)',
        badgeClass: 'bg-slate-800/90 text-slate-400 border-slate-700',
        cardClass:
          'bg-slate-950/60 border-slate-800/80 opacity-50 grayscale cursor-not-allowed pointer-events-none select-none',
        dotClass: 'bg-slate-600',
        priceClass: 'text-slate-500 line-through',
      };
    }
    if (zone.remaining <= 15) {
      return {
        label: `Sắp hết (Còn ${zone.remaining})`,
        badgeClass: 'bg-amber-500/20 text-amber-300 border-amber-500/40',
        cardClass: 'bg-slate-900 border-amber-500/40 hover:border-amber-400 cursor-pointer',
        dotClass: 'bg-amber-400',
        priceClass: 'text-emerald-400',
      };
    }
    return {
      label: `Còn ${zone.remaining} vé`,
      badgeClass: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40',
      cardClass: 'bg-slate-900 border-slate-700 hover:border-emerald-400 cursor-pointer',
      dotClass: 'bg-emerald-400',
      priceClass: 'text-emerald-400',
    };
  };

  // [DKAL-62] Chặn chọn khu vực đã hết vé ở cả UI lẫn handler logic
  const handleSelectZone = (zone) => {
    if (!zone || zone.remaining <= 0) return;
    setSelectedZone(zone);
    setQuantity(1);
  };

  const handleBookClick = () => {
    if (!currentUser) {
      onOpenAuth('login');
      return;
    }
    if (!selectedZone || selectedZone.remaining <= 0) return;
    onStartBooking(event, selectedZone, quantity);
  };

  const maxQty = selectedZone ? Math.min(5, selectedZone.remaining) : 1;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      {/* Nút quay lại Trang chủ */}
      <button
        onClick={onBack}
        className="inline-flex items-center gap-2 text-sm font-semibold text-slate-300 hover:text-emerald-400 transition"
      >
        <ArrowLeft className="w-4 h-4" />
        <span>Quay lại danh sách sự kiện</span>
      </button>

      {/* Banner & Thông tin tổng quan sự kiện */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 rounded-2xl overflow-hidden bg-slate-900/80 border border-slate-800 shadow-2xl">
        <div className="lg:col-span-5 relative min-h-[260px]">
          <img
            src={event.image}
            alt={event.title}
            className="w-full h-full object-cover"
          />
          <div className="absolute top-3 left-3 flex flex-wrap gap-2">
            <span className="px-2.5 py-1 rounded-lg text-xs font-bold bg-slate-950/85 text-emerald-400 border border-slate-700">
              {event.regionName}
            </span>
            <span className="px-2.5 py-1 rounded-lg text-xs font-bold bg-slate-950/85 text-slate-200 border border-slate-700">
              {event.categoryName}
            </span>
          </div>
        </div>

        <div className="lg:col-span-7 p-6 flex flex-col justify-between space-y-4">
          <div className="space-y-3">
            <h1 className="text-2xl sm:text-3xl font-extrabold text-white leading-tight">
              {event.title}
            </h1>
            <p className="text-sm text-slate-300 leading-relaxed">
              {event.description ||
                'Sự kiện âm nhạc đặc sắc với hệ thống âm thanh ánh sáng chuẩn quốc tế, hỗ trợ đặt vé theo sơ đồ khu vực và check-in bằng mã QR.'}
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 text-sm">
              <div className="flex items-start gap-2.5 p-3 rounded-xl bg-slate-950/80 border border-slate-800">
                <Calendar className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                <div>
                  <span className="text-xs text-slate-400 block">Thời gian biểu diễn</span>
                  <span className="font-semibold text-white">{event.dateDisplay}</span>
                </div>
              </div>
              <div className="flex items-start gap-2.5 p-3 rounded-xl bg-slate-950/80 border border-slate-800">
                <MapPin className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                <div>
                  <span className="text-xs text-slate-400 block">Địa điểm tổ chức</span>
                  <span className="font-semibold text-white">{event.venue}</span>
                </div>
              </div>
            </div>

            {/* Lineup nghệ sĩ */}
            <div className="pt-1">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5 mb-2">
                <Mic2 className="w-3.5 h-3.5 text-emerald-400" /> Nghệ sĩ biểu diễn (Lineup)
              </span>
              <div className="flex flex-wrap gap-2">
                {artists.map((artist, i) => (
                  <span
                    key={i}
                    className="px-3 py-1 rounded-full text-xs font-semibold bg-emerald-500/10 text-emerald-300 border border-emerald-500/30"
                  >
                    {artist}
                  </span>
                ))}
              </div>
            </div>
          </div>

          <div className="pt-4 border-t border-slate-800 flex flex-wrap items-center justify-between gap-3">
            <div>
              <span className="text-xs text-slate-400">Khung giá vé</span>
              <p className="text-xl font-extrabold text-emerald-400">
                {formatVND(event.minPrice)} – {formatVND(event.maxPrice)}
              </p>
            </div>
            <div className="flex items-center gap-4 text-xs text-slate-400">
              <span className="inline-flex items-center gap-1 text-emerald-400">
                <Clock className="w-4 h-4" /> Khóa giữ vé 10 phút
              </span>
              <span className="inline-flex items-center gap-1 text-cyan-400">
                <ShieldCheck className="w-4 h-4" /> Xuất vé điện tử QR
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* [DKAL-12] Bảng giá từng hạng vé (AC-1) */}
      <div className="rounded-2xl bg-slate-900/80 border border-slate-800 p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="text-lg font-extrabold text-white">Bảng Giá Từng Hạng Vé</h2>
            <p className="text-xs text-slate-400">
              So sánh giá vé, số lượng vé còn lại và trạng thái từng khu vực trước khi đặt.
            </p>
          </div>
          <span className="text-xs text-slate-400">
            Tổng số hạng vé: <strong className="text-white">{zones.length}</strong>
          </span>
        </div>

        <div className="overflow-x-auto rounded-xl border border-slate-800">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-950/90 text-xs uppercase text-slate-400 border-b border-slate-800">
              <tr>
                <th className="px-4 py-3">Mã khu vực</th>
                <th className="px-4 py-3">Tên hạng vé</th>
                <th className="px-4 py-3">Giá vé</th>
                <th className="px-4 py-3">Số vé còn lại</th>
                <th className="px-4 py-3">Trạng thái</th>
                <th className="px-4 py-3 text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/80 bg-slate-950/40">
              {zones.map((zone, idx) => {
                const st = getZoneStatus(zone);
                const isSoldOut = zone.remaining <= 0;
                const isSelected =
                  selectedZone &&
                  selectedZone.zoneId === zone.zoneId &&
                  selectedZone.code === zone.code;

                return (
                  <tr
                    key={zone.zoneId || zone.code || idx}
                    onMouseEnter={() => setHoveredZone(zone)}
                    onMouseLeave={() => setHoveredZone(null)}
                    className={`transition ${
                      isSelected && !isSoldOut ? 'bg-emerald-500/10' : 'hover:bg-slate-900/70'
                    }`}
                  >
                    <td className="px-4 py-3 font-bold text-white whitespace-nowrap">
                      <span className="inline-flex items-center gap-2">
                        <span className={`w-2.5 h-2.5 rounded-full ${st.dotClass}`} />
                        {zone.code}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-slate-200 font-medium">{zone.name}</td>
                    <td className={`px-4 py-3 font-extrabold whitespace-nowrap ${st.priceClass}`}>
                      {formatVND(zone.price)}
                    </td>
                    <td className="px-4 py-3 text-slate-300 whitespace-nowrap">
                      {isSoldOut ? '0 vé' : `${zone.remaining} vé`}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${st.badgeClass}`}>
                        {st.label}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <button
                        type="button"
                        disabled={isSoldOut}
                        onClick={() => handleSelectZone(zone)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                          isSoldOut
                            ? 'bg-slate-800 text-slate-500 cursor-not-allowed'
                            : isSelected
                            ? 'bg-emerald-500 text-slate-950'
                            : 'bg-slate-800 hover:bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                        }`}
                      >
                        {isSoldOut ? 'Hết vé' : isSelected ? 'Đang chọn' : 'Chọn khu vực'}
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* [DKAL-49] Sơ đồ khu vực sân khấu (Zone Map) & Khung chọn số lượng vé */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Cột trái: Sơ đồ sân khấu tương tác */}
        <div className="lg:col-span-8 rounded-2xl bg-slate-900/80 border border-slate-800 p-5 sm:p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h2 className="text-lg font-extrabold text-white">
                Sơ Đồ Khu Vực Sân Khấu (Zone Map)
              </h2>
              <p className="text-xs text-slate-400">
                Chọn hạng vé trực tiếp trên sơ đồ. Khu vực đã hết vé (Sold Out) được tự động khóa.
              </p>
            </div>
            <div className="flex items-center gap-3 text-xs text-slate-400">
              <span className="inline-flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-400" /> Còn vé
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded-full bg-amber-400" /> Sắp hết
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded-full bg-slate-500" /> Sold Out
              </span>
            </div>
          </div>

          {/* [DKAL-49] Thanh bộ lọc khu vực vé & sắp xếp giá */}
          <div className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-xl bg-slate-950/90 border border-slate-800">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-slate-400 mr-1">
                <Filter className="w-3.5 h-3.5 text-emerald-400" /> Lọc khu vực:
              </span>
              {[
                { id: 'ALL', label: `Tất cả (${zones.length})` },
                { id: 'AVAILABLE', label: 'Còn nhiều vé' },
                { id: 'ALMOST_FULL', label: 'Sắp hết' },
                { id: 'SOLD_OUT', label: 'Sold Out' },
              ].map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setZoneStatusFilter(opt.id)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition ${
                    zoneStatusFilter === opt.id
                      ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                      : 'bg-slate-900 text-slate-400 hover:text-white border border-slate-800'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <select
              aria-label="Sắp xếp hạng vé theo giá"
              value={zoneSortOrder}
              onChange={(e) => setZoneSortOrder(e.target.value)}
              className="px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-xs text-slate-200 focus:outline-none focus:border-emerald-500 cursor-pointer"
            >
              <option value="DEFAULT">Sắp xếp: Mặc định</option>
              <option value="PRICE_ASC">Giá: Thấp → Cao</option>
              <option value="PRICE_DESC">Giá: Cao → Thấp</option>
            </select>
          </div>

          {/* Minh họa sân khấu & Sơ đồ sân khấu SVG tương tác ([DKAL-42]) */}
          <div className="rounded-2xl bg-slate-950 border border-slate-800 p-5 space-y-5">
            <div className="mx-auto max-w-md py-3 rounded-b-[40px] bg-gradient-to-r from-emerald-500/25 via-cyan-400/35 to-emerald-500/25 border border-emerald-400/50 text-center">
              <span className="text-xs font-extrabold tracking-[0.25em] text-emerald-200 uppercase">
                SÂN KHẤU CHÍNH • MAIN STAGE
              </span>
            </div>

            {/* Sơ đồ sân khấu tương tác dạng SVG theo tầng khu vực (nhấn để chọn khu vực) */}
            {zones.length > 0 && (
              <div className="rounded-xl bg-slate-900/60 border border-slate-800/90 p-3">
                <svg
                  viewBox="0 0 600 170"
                  className="w-full h-auto max-h-44 select-none"
                  role="img"
                  aria-label="Sơ đồ sân khấu tương tác chọn khu vực vé"
                >
                  <path
                    d="M 150 6 L 450 6 L 420 34 L 180 34 Z"
                    fill="rgba(16, 185, 129, 0.18)"
                    stroke="#34d399"
                    strokeWidth="1.5"
                  />
                  <text
                    x="300"
                    y="24"
                    textAnchor="middle"
                    fill="#a7f3d0"
                    fontSize="11"
                    fontWeight="bold"
                    letterSpacing="2"
                  >
                    STAGE / SÂN KHẤU
                  </text>

                  {[...zones]
                    .sort((a, b) => b.price - a.price)
                    .map((zone, i, arr) => {
                      const isSoldOut = zone.remaining <= 0;
                      const isSelected =
                        selectedZone &&
                        selectedZone.zoneId === zone.zoneId &&
                        selectedZone.code === zone.code;
                      const rowH = Math.min(34, 118 / Math.max(1, arr.length));
                      const y = 44 + i * (rowH + 6);
                      const width = Math.min(540, 260 + i * 75);
                      const x = (600 - width) / 2;
                      const fill = isSoldOut
                        ? 'rgba(30, 41, 59, 0.55)'
                        : isSelected
                        ? 'rgba(16, 185, 129, 0.30)'
                        : zone.remaining <= 15
                        ? 'rgba(245, 158, 11, 0.18)'
                        : 'rgba(59, 130, 246, 0.16)';
                      const stroke = isSoldOut
                        ? '#475569'
                        : isSelected
                        ? '#34d399'
                        : zone.remaining <= 15
                        ? '#fbbf24'
                        : '#60a5fa';

                      return (
                        <g
                          key={zone.zoneId || zone.code || i}
                          onMouseEnter={() => setHoveredZone(zone)}
                          onMouseLeave={() => setHoveredZone(null)}
                          onClick={() => handleSelectZone(zone)}
                          style={{ cursor: isSoldOut ? 'not-allowed' : 'pointer' }}
                        >
                          <rect
                            x={x}
                            y={y}
                            width={width}
                            height={rowH}
                            rx="8"
                            fill={fill}
                            stroke={stroke}
                            strokeWidth={isSelected && !isSoldOut ? '2.5' : '1.2'}
                          />
                          <text
                            x="300"
                            y={y + rowH / 2 + 4}
                            textAnchor="middle"
                            fill={isSoldOut ? '#64748b' : '#f8fafc'}
                            fontSize="11"
                            fontWeight="bold"
                          >
                            {zone.code} • {formatVND(zone.price)} ({isSoldOut ? 'Sold Out' : `Còn ${zone.remaining}`})
                          </text>
                        </g>
                      );
                    })}
                </svg>
              </div>
            )}

            {/* [DKAL-12] Thanh thông tin chi tiết khi di chuột (hover) hoặc chạm (tap) vào khu vực (AC-2) */}
            {(() => {
              const previewZone = hoveredZone || selectedZone;
              if (!previewZone) return null;
              const previewStatus = getZoneStatus(previewZone);
              const isHovering = Boolean(hoveredZone);
              return (
                <div
                  data-testid="zone-live-preview"
                  className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-xl bg-slate-900/90 border border-slate-700/80 text-xs"
                >
                  <div className="flex items-center gap-2.5">
                    <Info className="w-4 h-4 text-cyan-400 shrink-0" />
                    <div>
                      <span className="text-slate-400">
                        {isHovering ? 'Đang xem khu vực: ' : 'Khu vực đang chọn: '}
                      </span>
                      <strong className="text-white">
                        {previewZone.code} — {previewZone.name}
                      </strong>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-3">
                    <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${previewStatus.badgeClass}`}>
                      {previewStatus.label}
                    </span>
                    <span className={`text-sm font-extrabold ${previewStatus.priceClass}`}>
                      {formatVND(previewZone.price)}
                    </span>
                    <span className="text-slate-300 font-semibold">
                      Còn lại: {previewZone.remaining > 0 ? `${previewZone.remaining} vé` : '0 vé'}
                    </span>
                  </div>
                </div>
              );
            })()}

            {/* Các tầng khu vực vé */}
            {filteredZones.length === 0 ? (
              <div className="py-8 text-center text-xs text-slate-400">
                Không có khu vực vé nào khớp bộ lọc đã chọn.
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                {filteredZones.map((zone, idx) => {
                  const st = getZoneStatus(zone);
                  const isSoldOut = zone.remaining <= 0;
                  const isSelected =
                    selectedZone &&
                    selectedZone.zoneId === zone.zoneId &&
                    selectedZone.code === zone.code;
                  const isHovered =
                    hoveredZone &&
                    hoveredZone.zoneId === zone.zoneId &&
                    hoveredZone.code === zone.code;

                  return (
                    <div
                      key={zone.zoneId || zone.code || idx}
                      onMouseEnter={() => setHoveredZone(zone)}
                      onMouseLeave={() => setHoveredZone(null)}
                      className="relative group"
                    >
                      <button
                        type="button"
                        disabled={isSoldOut}
                        aria-disabled={isSoldOut}
                        onFocus={() => setHoveredZone(zone)}
                        onBlur={() => setHoveredZone(null)}
                        title={
                          isSoldOut
                            ? 'Khu vực này đã bán hết vé (Sold Out) — Đã khóa chọn'
                            : `Chọn hạng vé ${zone.name}`
                        }
                        onClick={() => handleSelectZone(zone)}
                        className={`w-full relative p-4 rounded-xl border text-left transition-all ${st.cardClass} ${
                          isSelected && !isSoldOut
                            ? 'ring-2 ring-emerald-400 border-emerald-400 bg-emerald-500/10 scale-[1.01]'
                            : ''
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 mb-2">
                          <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-white">
                            <span className={`w-2.5 h-2.5 rounded-full ${st.dotClass}`} />
                            {zone.code}
                          </span>
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${st.badgeClass}`}>
                            {st.label}
                          </span>
                        </div>

                        <p className="text-sm font-semibold text-slate-200 line-clamp-2 min-h-[2.5rem]">
                          {zone.name}
                        </p>

                        <div className="mt-3 pt-2.5 border-t border-slate-800/80 flex items-center justify-between">
                          <span className={`text-base font-extrabold ${st.priceClass}`}>
                            {formatVND(zone.price)}
                          </span>
                          {isSelected && !isSoldOut && (
                            <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                          )}
                          {isSoldOut && (
                            <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-slate-500">
                              <Lock className="w-3.5 h-3.5" /> Đã khóa
                            </span>
                          )}
                        </div>
                      </button>

                      {/* Tooltip chi tiết khi hover hoặc focus vào khu vực */}
                      {isHovered && (
                        <div
                          role="tooltip"
                          className="pointer-events-none absolute -top-2 left-1/2 -translate-x-1/2 -translate-y-full z-20 w-56 rounded-xl bg-slate-950 border border-slate-700 shadow-2xl p-3 text-xs space-y-1"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-bold text-white">{zone.code}</span>
                            <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${st.badgeClass}`}>
                              {st.label}
                            </span>
                          </div>
                          <p className="text-slate-300 truncate">{zone.name}</p>
                          <div className="flex items-center justify-between pt-1 border-t border-slate-800">
                            <span className={`font-extrabold ${st.priceClass}`}>{formatVND(zone.price)}</span>
                            <span className="text-slate-400">
                              Còn: <strong className="text-white">{zone.remaining > 0 ? zone.remaining : 0}</strong> vé
                            </span>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Cột phải: Tóm tắt đơn đặt vé & Nút giữ chỗ 10 phút */}
        <div className="lg:col-span-4">
          <div className="rounded-2xl bg-slate-900/90 border border-slate-800 p-5 space-y-4 sticky top-20">
            <h3 className="text-base font-extrabold text-white flex items-center gap-2">
              <Ticket className="w-4 h-4 text-emerald-400" /> Thông Tin Đặt Vé
            </h3>

            {!selectedZone ? (
              <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 text-center text-sm text-slate-400">
                Sự kiện hiện đã hết toàn bộ các hạng vé (Sold Out).
              </div>
            ) : (
              <>
                <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 space-y-1.5 text-sm">
                  <div className="flex justify-between">
                    <span className="text-slate-400">Hạng vé:</span>
                    <span className="font-bold text-white">{selectedZone.name}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-400">Mã khu vực:</span>
                    <span className="font-semibold text-emerald-400">{selectedZone.code}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-400">Đơn giá:</span>
                    <span className="font-semibold text-white">{formatVND(selectedZone.price)}</span>
                  </div>
                </div>

                {/* Bộ chọn số lượng vé */}
                <div className="flex items-center justify-between p-3.5 rounded-xl bg-slate-950 border border-slate-800">
                  <span className="text-sm text-slate-300 font-medium">Số lượng vé (tối đa 5)</span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                      className="w-8 h-8 rounded-lg bg-slate-800 hover:bg-slate-700 flex items-center justify-center text-white"
                    >
                      <Minus className="w-4 h-4" />
                    </button>
                    <span className="w-8 text-center font-extrabold text-white">{quantity}</span>
                    <button
                      type="button"
                      onClick={() => setQuantity((q) => Math.min(maxQty, q + 1))}
                      className="w-8 h-8 rounded-lg bg-slate-800 hover:bg-slate-700 flex items-center justify-center text-white"
                    >
                      <Plus className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <div className="pt-3 border-t border-slate-800 flex items-center justify-between">
                  <span className="text-sm text-slate-400">Tổng thanh toán</span>
                  <span className="text-xl font-extrabold text-emerald-400">
                    {formatVND(selectedZone.price * quantity)}
                  </span>
                </div>

                <button
                  type="button"
                  disabled={loadingHold}
                  onClick={handleBookClick}
                  className="w-full py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-60 text-slate-950 font-extrabold text-sm shadow-lg shadow-emerald-500/20 transition"
                >
                  {loadingHold
                    ? 'Đang khóa giữ chỗ...'
                    : currentUser
                    ? 'Đặt vé & Giữ chỗ 10 phút'
                    : 'Đăng nhập để đặt vé'}
                </button>

                <p className="text-[11px] text-slate-400 text-center">
                  Vé sẽ được giữ tạm thời trong <strong>10 phút</strong> để chống đặt trùng trong quá trình thanh toán.
                </p>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
