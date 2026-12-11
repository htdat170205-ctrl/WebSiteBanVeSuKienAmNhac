import React, { useState, useMemo, useEffect } from 'react';
import {
  Music,
  MapPin,
  Search,
  Calendar,
  Ticket,
  Sparkles,
  Bot,
  Send,
  X,
  ChevronRight,
  Flame,
  Clock,
  CheckCircle2,
  AlertCircle,
  Phone,
  Mail,
  ShieldCheck,
  QrCode,
  SlidersHorizontal,
  User,
  Mic2,
  Guitar,
  Disc3,
  Radio,
  LogOut
} from 'lucide-react';
import AuthModal from './components/AuthModal';
import RoleDashboard from './components/RoleDashboard';
import {
  REGIONS as MOCK_REGIONS,
  CATEGORIES,
  EVENTS_DATA as MOCK_EVENTS,
  CHATBOT_FAQS,
} from './data/mockEvents';

const API = 'http://localhost:5000/api';

// Helper format tiền VNĐ
const formatVND = (amount) => {
  return new Intl.NumberFormat('vi-VN').format(amount) + 'đ';
};

export default function App() {
  // Dữ liệu lấy từ SQL Server qua API; nếu API chưa chạy thì dùng dữ liệu mẫu
  const [EVENTS_DATA, setEvents] = useState(MOCK_EVENTS);
  const [REGIONS, setRegions] = useState(MOCK_REGIONS);
  const [dbStatus, setDbStatus] = useState('Đang kết nối...');

  const [authUser, setAuthUser] = useState(() => {
    try {
      const saved = localStorage.getItem('dkal_user');
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });
  const [isAuthOpen, setIsAuthOpen] = useState(false);
  const [activeView, setActiveView] = useState('home');

  const handleAuthSuccess = ({ user, token, redirectTo }) => {
    localStorage.setItem('dkal_token', token);
    localStorage.setItem('dkal_user', JSON.stringify(user));
    setAuthUser(user);
    if (redirectTo === '/admin') setActiveView('admin');
    else if (redirectTo === '/organizer') setActiveView('organizer');
    else setActiveView('home');
  };

  const handleLogout = () => {
    localStorage.removeItem('dkal_token');
    localStorage.removeItem('dkal_user');
    setAuthUser(null);
    setActiveView('home');
  };

  useEffect(() => {
    Promise.all([
      fetch(`${API}/events`).then((r) => (r.ok ? r.json() : Promise.reject(r.status))),
      fetch(`${API}/regions`).then((r) => (r.ok ? r.json() : Promise.reject(r.status))),
    ])
      .then(([events, regions]) => {
        setEvents(events);
        setRegions([
          { id: 'ALL', name: 'Toàn quốc', shortName: 'Toàn quốc', count: events.length },
          ...regions,
        ]);
        setDbStatus('SQL Server');
      })
      .catch(() => setDbStatus('Dữ liệu mẫu (chưa kết nối SQL Server)'));
  }, []);

  // State cho [DKAL-34] & [DKAL-58] [1.2.5]: Bộ lọc khu vực & thanh tìm kiếm trang chủ
  const [selectedRegion, setSelectedRegion] = useState('ALL');
  const [selectedCategory, setSelectedCategory] = useState('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [priceFilter, setPriceFilter] = useState('ALL'); // ALL | UNDER_700K | 700K_TO_1M | ABOVE_1M

  // State xem nhanh sơ đồ khu vực vé (Zone Map Preview)
  const [selectedEventModal, setSelectedEventModal] = useState(null);
  const [selectedZone, setSelectedZone] = useState(null);

  // State cho Widget Chatbot AI gợi ý sự kiện theo khu vực
  const [isChatOpen, setIsChatOpen] = useState(false);
  const [chatInput, setChatInput] = useState('');
  const [chatMessages, setChatMessages] = useState([
    {
      sender: 'bot',
      text: 'Xin chào! Mình là DKAL AI Assistant 🎵. Bạn muốn tìm đêm nhạc/concert ở khu vực nào (TP.HCM/SG, Hà Nội, Đà Lạt, Đà Nẵng), gu nhạc hay ngân sách bao nhiêu?'
    }
  ]);

  // Lọc danh sách sự kiện theo khu vực, danh mục dòng nhạc, từ khóa và mức giá
  const filteredEvents = useMemo(() => {
    return EVENTS_DATA.filter((evt) => {
      const matchRegion = selectedRegion === 'ALL' || evt.regionId === selectedRegion;
      const matchCategory = selectedCategory === 'ALL' || evt.category === selectedCategory;
      const query = searchQuery.trim().toLowerCase();
      const matchSearch =
        !query ||
        evt.title.toLowerCase().includes(query) ||
        evt.venue.toLowerCase().includes(query) ||
        evt.regionName.toLowerCase().includes(query) ||
        evt.artists.some((a) => a.toLowerCase().includes(query));

      let matchPrice = true;
      if (priceFilter === 'UNDER_700K') matchPrice = evt.minPrice < 700000;
      else if (priceFilter === '700K_TO_1M') matchPrice = evt.minPrice >= 700000 && evt.minPrice <= 1000000;
      else if (priceFilter === 'ABOVE_1M') matchPrice = evt.minPrice > 1000000;

      return matchRegion && matchCategory && matchSearch && matchPrice;
    });
  }, [selectedRegion, selectedCategory, searchQuery, priceFilter]);

  // Sự kiện nổi bật (Hero Spotlight)
  const featuredEvents = useMemo(() => {
    return EVENTS_DATA.filter((e) => e.featured);
  }, []);

  // Xử lý gửi tin nhắn Chatbot AI (hỗ trợ cả viết tắt "SG" -> "TP.HCM", "HN" -> "Hà Nội")
  const handleSendChat = (customQuestion) => {
    const questionText = customQuestion || chatInput;
    if (!questionText.trim()) return;

    const newMsgs = [...chatMessages, { sender: 'user', text: questionText }];
    setChatMessages(newMsgs);
    if (!customQuestion) setChatInput('');

    const q = questionText.toLowerCase();
    let reply = '';

    if (q.includes('sg') || q.includes('sài gòn') || q.includes('hcm') || q.includes('hồ chí minh')) {
      reply =
        '📍 Tại khu vực TP. Hồ Chí Minh (SG), hiện có 4 sự kiện nổi bật:\n' +
        '1. ANH TRAI SAY HI CONCERT 2026 (19/12 - Vạn Phúc City): Vé Tiêu chuẩn 800.000đ | Fanzone 1.800.000đ | Hạng SVIP 4.500.000đ.\n' +
        '2. HOZO SUPER FEST 2026 (22/12 - Phố đi bộ Nguyễn Huệ): Vé từ 350.000đ - VIP 1.500.000đ.\n' +
        '3. RAVVOLUTION EDM FESTIVAL (26/12 - SECC Q.7): Vé từ 950.000đ - VVIP 5.000.000đ.\n' +
        '4. RAP VIỆT ALL-STAR CONCERT (28/12 - NTĐ Quân Khu 7): Vé từ 700.000đ - Hạng VIP 3.200.000đ.';
    } else if (q.includes('hà nội') || q.includes('hn')) {
      reply =
        '📍 Tại khu vực Hà Nội, hiện có 2 đêm nhạc lớn:\n' +
        '• Những Thành Phố Mơ Màng Winter Tour (24/12 - Công viên Yên Sở): Vé từ 650.000đ - VIP 1.500.000đ.\n' +
        '• STORII Concert 03 - Hà Anh Tuấn (03/01/2027 - TT Hội nghị Quốc gia): Giá 1.200.000đ - 6.000.000đ (Đã Sold Out).';
    } else if (q.includes('đà lạt') || q.includes('acoustic') || q.includes('indie')) {
      reply =
        '🌲 Với gu Indie/Acoustic hoặc khu vực Đà Lạt, gợi ý cho bạn:\n' +
        '• Mây Lang Thang Đà Lạt (20/12 - Hà Anh Tuấn, Lê Hiếu): Vé từ 500.000đ - VIP 2.200.000đ (Sắp hết vé).\n' +
        '• Soul of the Forest Hồ Tuyền Lâm (05/01/2027 - Hoàng Dũng): Vé từ 550.000đ - VIP 1.800.000đ.';
    } else if (q.includes('đà nẵng') || q.includes('countdown')) {
      reply =
        '🎆 Tại Đà Nẵng có sự kiện ĐÀ NẴNG BEACH COUNTDOWN 2027 (31/12 tại Công viên Biển Đông) với Sơn Tùng M-TP, Soobin, Tóc Tiên. Giá vé từ 450.000đ - VIP Lounge 2.500.000đ.';
    } else {
      const matchedFaq = CHATBOT_FAQS.find((f) => f.question.toLowerCase() === q);
      reply = matchedFaq
        ? matchedFaq.answer
        : 'Mình đã ghi nhận yêu cầu! Bạn có thể chọn nhanh bộ lọc Khu vực (TP.HCM, Hà Nội, Đà Lạt, Đà Nẵng) ngay trên Trang chủ hoặc hỏi mình về giá vé VIP, lịch diễn và gu nhạc bạn yêu thích nhé!';
    }

    setTimeout(() => {
      setChatMessages((prev) => [...prev, { sender: 'bot', text: reply }]);
    }, 350);
  };

  // Render icon danh mục [1.2.7]
  const renderCategoryIcon = (iconName) => {
    switch (iconName) {
      case 'Mic2':
        return <Mic2 className="w-4 h-4" />;
      case 'Guitar':
        return <Guitar className="w-4 h-4" />;
      case 'Disc3':
        return <Disc3 className="w-4 h-4" />;
      case 'Radio':
        return <Radio className="w-4 h-4" />;
      case 'Music':
        return <Music className="w-4 h-4" />;
      default:
        return <Sparkles className="w-4 h-4" />;
    }
  };

  // Render nhãn trạng thái vé [1.2.8]
  const getStatusBadge = (status, label) => {
    switch (status) {
      case 'HOT':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-rose-500/90 text-white shadow-sm">
            <Flame className="w-3.5 h-3.5 fill-current" /> {label}
          </span>
        );
      case 'ALMOST_FULL':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-amber-500/90 text-slate-950 shadow-sm">
            <Clock className="w-3.5 h-3.5" /> {label}
          </span>
        );
      case 'SOLD_OUT':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-slate-700/95 text-slate-300 border border-slate-600">
            <AlertCircle className="w-3.5 h-3.5" /> {label}
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-500/90 text-slate-950 shadow-sm">
            <CheckCircle2 className="w-3.5 h-3.5" /> {label}
          </span>
        );
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#0B0F19] text-slate-100">
      {/* =====================================================================
          [DKAL-34] [1.1.3] HEADER & THANH CHỌN KHU VỰC (REGION SELECTOR)
      ====================================================================== */}
      <header className="sticky top-0 z-40 bg-[#0B0F19]/90 backdrop-blur-md border-b border-slate-800/80">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-3">
          {/* Logo thương hiệu DKAL */}
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-emerald-400 to-cyan-500 flex items-center justify-center shadow-lg shadow-emerald-500/20">
              <Ticket className="w-5 h-5 text-slate-950 stroke-[2.5]" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-extrabold text-lg tracking-tight text-white">
                  DKAL<span className="text-emerald-400">TICKET</span>
                </span>
                <span className="hidden sm:inline-block text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
                  M1 • Sprint 1
                </span>
              </div>
              <p className="text-[11px] text-slate-400 hidden sm:block">
                Vé sự kiện âm nhạc theo khu vực & Trợ lý AI
              </p>
            </div>
          </div>

          {/* Thanh chọn nhanh Khu vực trên Header (Region Selector) */}
          <div className="flex items-center gap-2 sm:gap-3">
            <div className="flex items-center bg-slate-900/90 border border-slate-700/80 rounded-xl px-2.5 py-1.5 text-xs sm:text-sm">
              <MapPin className="w-4 h-4 text-emerald-400 mr-1.5 shrink-0" />
              <span className="text-slate-400 mr-1.5 hidden md:inline">Khu vực:</span>
              <select
                aria-label="Chọn khu vực sự kiện"
                value={selectedRegion}
                onChange={(e) => setSelectedRegion(e.target.value)}
                className="bg-transparent font-semibold text-white focus:outline-none cursor-pointer pr-1"
              >
                {REGIONS.map((reg) => (
                  <option key={reg.id} value={reg.id} className="bg-slate-900 text-white">
                    {reg.name} ({reg.count})
                  </option>
                ))}
              </select>
            </div>

            <button
              onClick={() => setIsChatOpen(true)}
              className="hidden sm:inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-gradient-to-r from-violet-600 to-indigo-600 hover:from-violet-500 hover:to-indigo-500 text-white shadow-md shadow-indigo-500/20 transition"
            >
              <Bot className="w-4 h-4" />
              <span>Tư vấn AI</span>
            </button>

            {authUser ? (
              <div className="inline-flex items-center gap-2">
                {(authUser.role === 'Organizer' || authUser.role === 'Admin') && (
                  <button
                    onClick={() => setActiveView(authUser.role === 'Admin' ? 'admin' : 'organizer')}
                    className="hidden sm:inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 hover:bg-emerald-500/30 transition"
                  >
                    {authUser.role}
                  </button>
                )}
                <span className="hidden md:inline text-xs font-medium text-slate-200">
                  {authUser.fullName}
                </span>
                <button
                  onClick={handleLogout}
                  title="Đăng xuất"
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 transition"
                >
                  <LogOut className="w-4 h-4 text-rose-400" />
                  <span className="hidden sm:inline">Đăng xuất</span>
                </button>
              </div>
            ) : (
              <button
                onClick={() => setIsAuthOpen(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 transition"
              >
                <User className="w-4 h-4 text-emerald-400" />
                <span className="hidden sm:inline">Đăng nhập</span>
              </button>
            )}
          </div>
        </div>
      </header>

      <RoleDashboard
        user={authUser}
        activeView={activeView}
        onBackHome={() => setActiveView('home')}
      />

      <AuthModal
        isOpen={isAuthOpen}
        onClose={() => setIsAuthOpen(false)}
        onAuthSuccess={handleAuthSuccess}
      />

      {/* =====================================================================
          [DKAL-34] & [DKAL-9] HERO BANNER SỰ KIỆN TÂM ĐIỂM
      ====================================================================== */}
      <section className="relative overflow-hidden border-b border-slate-800/80 bg-gradient-to-b from-slate-900 via-[#0B0F19] to-[#0B0F19] pt-8 pb-12">
        {/* Hiệu ứng ánh sáng sân khấu */}
        <div className="absolute -top-24 left-1/4 w-96 h-96 bg-emerald-500/15 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute top-10 right-1/4 w-96 h-96 bg-violet-600/15 rounded-full blur-3xl pointer-events-none" />

        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
            {/* Cột trái: Thông điệp & Khám phá theo khu vực */}
            <div className="lg:col-span-7 space-y-5">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-xs font-semibold">
                <Sparkles className="w-3.5 h-3.5" />
                <span>Hệ thống đặt vé sự kiện âm nhạc thông minh theo khu vực</span>
              </div>

              <h1 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold tracking-tight text-white leading-tight">
                Săn Vé Đêm Nhạc Đỉnh Cao{' '}
                <span className="text-transparent bg-clip-text bg-gradient-to-r from-emerald-400 via-teal-300 to-cyan-400">
                  Ngay Tại Khu Vực Của Bạn
                </span>
              </h1>

              <p className="text-slate-300 text-sm sm:text-base max-w-2xl leading-relaxed">
                Khám phá hàng loạt Live Concert, Indie Acoustic và EDM Festival tại{' '}
                <strong className="text-white">TP.HCM, Hà Nội, Đà Lạt, Đà Nẵng</strong>. Chọn vị trí trực quan trên sơ đồ sân khấu (Zone Map), giữ vé 10 phút và hỏi đáp trực tiếp cùng{' '}
                <strong className="text-emerald-400">Chatbot AI</strong>.
              </p>

              {/* Các nút chọn nhanh Khu vực nổi bật */}
              <div className="pt-1">
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-2.5">
                  Chọn nhanh khu vực sự kiện:
                </p>
                <div className="flex flex-wrap gap-2">
                  {REGIONS.map((region) => {
                    const active = selectedRegion === region.id;
                    return (
                      <button
                        key={region.id}
                        onClick={() => setSelectedRegion(region.id)}
                        className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs sm:text-sm font-semibold transition-all ${
                          active
                            ? 'bg-emerald-500 text-slate-950 shadow-lg shadow-emerald-500/25 scale-[1.02]'
                            : 'bg-slate-900/90 text-slate-300 hover:bg-slate-800 border border-slate-800'
                        }`}
                      >
                        <MapPin className={`w-3.5 h-3.5 ${active ? 'text-slate-950' : 'text-emerald-400'}`} />
                        <span>{region.shortName}</span>
                        <span
                          className={`text-[11px] px-1.5 py-0.2 rounded-full ${
                            active ? 'bg-slate-950/20 text-slate-950 font-bold' : 'bg-slate-800 text-slate-400'
                          }`}
                        >
                          {region.count}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Cột phải: Thẻ Hero Spotlight Concert Tâm Điểm */}
            <div className="lg:col-span-5">
              {featuredEvents[0] && (
                <div className="relative rounded-2xl overflow-hidden border border-slate-700/80 bg-slate-900/90 shadow-2xl group">
                  <div className="relative h-56 sm:h-64 overflow-hidden">
                    <img
                      src={featuredEvents[0].image}
                      alt={featuredEvents[0].title}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-slate-950 via-slate-950/40 to-transparent" />
                    <div className="absolute top-3 left-3 flex items-center gap-2">
                      <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-emerald-400 text-slate-950">
                        CONCERT TÂM ĐIỂM
                      </span>
                      {getStatusBadge(featuredEvents[0].status, featuredEvents[0].statusLabel)}
                    </div>
                    <div className="absolute bottom-3 left-3 right-3">
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-300 mb-1">
                        <MapPin className="w-3.5 h-3.5" /> {featuredEvents[0].regionName}
                      </span>
                      <h2 className="text-lg sm:text-xl font-bold text-white line-clamp-2">
                        {featuredEvents[0].title}
                      </h2>
                    </div>
                  </div>
                  <div className="p-4 flex items-center justify-between gap-3 bg-slate-900/95">
                    <div>
                      <p className="text-xs text-slate-400 flex items-center gap-1.5">
                        <Calendar className="w-3.5 h-3.5 text-emerald-400" />
                        {featuredEvents[0].dateDisplay}
                      </p>
                      <p className="text-sm font-bold text-emerald-400 mt-1">
                        Giá vé từ: {formatVND(featuredEvents[0].minPrice)}
                      </p>
                    </div>
                    <button
                      onClick={() => {
                        setSelectedEventModal(featuredEvents[0]);
                        setSelectedZone(featuredEvents[0].zones[0]);
                      }}
                      className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold bg-emerald-500 hover:bg-emerald-400 text-slate-950 transition shrink-0"
                    >
                      <span>Xem sơ đồ vé</span>
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* =====================================================================
              [DKAL-58] [1.2.5] THANH TÌM KIẾM & BỘ LỌC KHU VỰC TRANG CHỦ
          ====================================================================== */}
          <div className="mt-8 p-3 sm:p-4 rounded-2xl bg-slate-900/95 border border-slate-800 shadow-xl">
            <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
              {/* Ô tìm kiếm tên concert, nghệ sĩ, địa điểm */}
              <div className="md:col-span-5 relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Tìm tên sự kiện, ca sĩ (Hà Anh Tuấn, HIEUTHUHAI...), địa điểm..."
                  className="w-full pl-10 pr-8 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500"
                />
                {searchQuery && (
                  <button
                    onClick={() => setSearchQuery('')}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>

              {/* Dropdown chọn Khu vực */}
              <div className="md:col-span-3 flex items-center bg-slate-950 border border-slate-800 rounded-xl px-3 py-2.5">
                <MapPin className="w-4 h-4 text-emerald-400 mr-2 shrink-0" />
                <select
                  aria-label="Bộ lọc khu vực trang chủ"
                  value={selectedRegion}
                  onChange={(e) => setSelectedRegion(e.target.value)}
                  className="w-full bg-transparent text-sm text-white focus:outline-none cursor-pointer"
                >
                  {REGIONS.map((reg) => (
                    <option key={reg.id} value={reg.id} className="bg-slate-900">
                      Khu vực: {reg.name}
                    </option>
                  ))}
                </select>
              </div>

              {/* Dropdown lọc theo khoảng giá vé */}
              <div className="md:col-span-3 flex items-center bg-slate-950 border border-slate-800 rounded-xl px-3 py-2.5">
                <SlidersHorizontal className="w-4 h-4 text-emerald-400 mr-2 shrink-0" />
                <select
                  aria-label="Bộ lọc mức giá vé"
                  value={priceFilter}
                  onChange={(e) => setPriceFilter(e.target.value)}
                  className="w-full bg-transparent text-sm text-white focus:outline-none cursor-pointer"
                >
                  <option value="ALL" className="bg-slate-900">Mọi mức giá vé</option>
                  <option value="UNDER_700K" className="bg-slate-900">Giá vé từ dưới 700.000đ</option>
                  <option value="700K_TO_1M" className="bg-slate-900">Từ 700.000đ - 1.000.000đ</option>
                  <option value="ABOVE_1M" className="bg-slate-900">Cao cấp trên 1.000.000đ</option>
                </select>
              </div>

              {/* Nút xóa bộ lọc */}
              <div className="md:col-span-1 flex items-center justify-center">
                <button
                  onClick={() => {
                    setSelectedRegion('ALL');
                    setSelectedCategory('ALL');
                    setSearchQuery('');
                    setPriceFilter('ALL');
                  }}
                  title="Đặt lại bộ lọc"
                  className="w-full h-full py-2.5 px-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-300 transition"
                >
                  Đặt lại
                </button>
              </div>
            </div>

            {/* =====================================================================
                [1.2.7] PHÂN LOẠI DANH MỤC SỰ KIỆN ÂM NHẠC TRÊN TRANG CHỦ
            ====================================================================== */}
            <div className="mt-3 pt-3 border-t border-slate-800/80 flex items-center gap-2 overflow-x-auto pb-1">
              <span className="text-xs font-semibold text-slate-400 shrink-0 mr-1">
                Dòng nhạc:
              </span>
              {CATEGORIES.map((cat) => {
                const active = selectedCategory === cat.id;
                return (
                  <button
                    key={cat.id}
                    onClick={() => setSelectedCategory(cat.id)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold shrink-0 transition ${
                      active
                        ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                        : 'bg-slate-950/70 text-slate-400 hover:text-white border border-slate-800'
                    }`}
                  >
                    {renderCategoryIcon(cat.icon)}
                    <span>{cat.name}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* =====================================================================
          [DKAL-54] [1.2.4] & [1.2.8] DANH SÁCH THẺ SỰ KIỆN NỔI BẬT THEO KHU VỰC
          (ĐÃ FIX BUG [DKAL-46]: CHỐNG VỠ KHUNG TRÊN MÀN HÌNH < 375PX KHI TÊN DÀI)
      ====================================================================== */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-10">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-6">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-xl sm:text-2xl font-extrabold text-white">
                Sự Kiện Âm Nhạc Nổi Bật Theo Khu Vực
              </h2>
              <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
                {filteredEvents.length} sự kiện
              </span>
            </div>
            <p className="text-xs sm:text-sm text-slate-400 mt-1">
              Đang hiển thị khu vực:{' '}
              <strong className="text-emerald-400">
                {REGIONS.find((r) => r.id === selectedRegion)?.name}
              </strong>{' '}
              • Nhấn vào từng thẻ sự kiện để xem sơ đồ khu vực vé (Zone Map)
            </p>
          </div>

          {/* Chú thích trạng thái vé [1.2.8] */}
          <div className="flex flex-wrap items-center gap-3 text-xs text-slate-400">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-400" /> Đang mở bán
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-rose-500" /> Bán chạy
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-amber-400" /> Sắp hết vé
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-slate-600" /> Hết vé (Sold Out)
            </span>
          </div>
        </div>

        {/* Grid danh sách thẻ sự kiện (Event Cards) */}
        {filteredEvents.length === 0 ? (
          <div className="rounded-2xl border border-slate-800 bg-slate-900/50 p-12 text-center">
            <Music className="w-12 h-12 text-slate-600 mx-auto mb-3" />
            <h3 className="text-lg font-bold text-white">
              Không tìm thấy sự kiện âm nhạc phù hợp
            </h3>
            <p className="text-sm text-slate-400 mt-1 mb-4">
              Hãy thử chuyển sang khu vực khác hoặc đặt lại bộ lọc tìm kiếm.
            </p>
            <button
              onClick={() => {
                setSelectedRegion('ALL');
                setSelectedCategory('ALL');
                setSearchQuery('');
                setPriceFilter('ALL');
              }}
              className="px-4 py-2 rounded-xl bg-emerald-500 text-slate-950 font-bold text-sm hover:bg-emerald-400 transition"
            >
              Xem tất cả sự kiện toàn quốc
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {filteredEvents.map((event) => {
              const isSoldOut = event.status === 'SOLD_OUT';
              return (
                <article
                  key={event.id}
                  className="group rounded-2xl overflow-hidden bg-slate-900/80 border border-slate-800/90 hover:border-emerald-500/50 transition-all duration-300 flex flex-col shadow-lg hover:shadow-emerald-500/10 min-w-0"
                >
                  {/* Ảnh bìa + Nhãn Khu vực + Nhãn Trạng thái vé [1.2.8] */}
                  <div className="relative h-48 overflow-hidden bg-slate-950">
                    <img
                      src={event.image}
                      alt={event.title}
                      className={`w-full h-full object-cover group-hover:scale-105 transition-transform duration-500 ${
                        isSoldOut ? 'grayscale opacity-75' : ''
                      }`}
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-slate-950 via-transparent to-black/30" />

                    {/* Góc trên trái & phải: Nhãn Khu vực + Nhãn Trạng thái vé (tránh đè nhau trên < 375px) */}
                    <div className="absolute top-3 inset-x-3 flex items-start justify-between gap-2">
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold bg-slate-950/85 text-emerald-400 backdrop-blur-md border border-slate-700/80 min-w-0 max-w-[55%]">
                        <MapPin className="w-3.5 h-3.5 shrink-0" />
                        <span className="truncate">{event.regionName}</span>
                      </span>
                      <div className="shrink-0">
                        {getStatusBadge(event.status, event.statusLabel)}
                      </div>
                    </div>

                    {/* Góc dưới trái: Nhãn Danh mục âm nhạc [1.2.7] */}
                    <div className="absolute bottom-2.5 left-3 right-3">
                      <span className="inline-block max-w-full truncate px-2 py-0.5 rounded text-[11px] font-semibold bg-slate-900/90 text-slate-300 border border-slate-700">
                        {event.categoryName}
                      </span>
                    </div>
                  </div>

                  {/* Nội dung thẻ sự kiện - Xử lý chống vỡ khung mobile < 375px [DKAL-46] */}
                  <div className="p-3.5 sm:p-5 flex-1 flex flex-col justify-between min-w-0">
                    <div className="min-w-0">
                      <h3
                        title={event.title}
                        className="event-card-title font-bold text-base sm:text-lg text-white group-hover:text-emerald-400 transition line-clamp-2 leading-snug min-h-[2.75rem]"
                      >
                        {event.title}
                      </h3>

                      {/* Lineup nghệ sĩ */}
                      <p className="text-xs text-slate-400 mt-1.5 truncate">
                        <span className="text-slate-500">Lineup:</span>{' '}
                        <span className="text-slate-300 font-medium">
                          {event.artists.join(', ')}
                        </span>
                      </p>

                      {/* [1.2.8] Thời gian & Địa điểm tổ chức */}
                      <div className="mt-3 space-y-1.5 text-xs text-slate-300 min-w-0">
                        <div className="flex items-center gap-2 min-w-0">
                          <Calendar className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                          <span className="truncate">{event.dateDisplay}</span>
                        </div>
                        <div className="flex items-start gap-2 min-w-0">
                          <MapPin className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                          <span className="line-clamp-1 break-words text-slate-400 min-w-0">
                            {event.venue}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Chân thẻ: Giá vé từ (Min Price) & Nút Chọn khu vực vé */}
                    <div className="mt-4 pt-3.5 border-t border-slate-800/80 flex flex-wrap items-center justify-between gap-2 min-w-0">
                      <div className="min-w-0">
                        <span className="text-[11px] text-slate-400 block">Giá vé từ</span>
                        <span className="text-sm sm:text-lg font-extrabold text-emerald-400 break-words">
                          {formatVND(event.minPrice)}
                        </span>
                      </div>

                      <button
                        onClick={() => {
                          setSelectedEventModal(event);
                          setSelectedZone(
                            event.zones.find((z) => z.remaining > 0) || event.zones[0]
                          );
                        }}
                        className={`inline-flex items-center gap-1.5 px-3 sm:px-3.5 py-2 rounded-xl text-xs font-bold transition shrink-0 ${
                          isSoldOut
                            ? 'bg-slate-800 text-slate-400 hover:bg-slate-700'
                            : 'bg-emerald-500 hover:bg-emerald-400 text-slate-950 shadow-md shadow-emerald-500/15'
                        }`}
                      >
                        <Ticket className="w-3.5 h-3.5 shrink-0" />
                        <span>{isSoldOut ? 'Xem sơ đồ' : 'Chọn khu vực vé'}</span>
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </main>

      {/* =====================================================================
          [DKAL-59] [1.2.6] FOOTER (CHÂN TRANG), THÔNG TIN LIÊN HỆ BTC & ĐIỀU KHOẢN ĐẶT VÉ
      ====================================================================== */}
      <footer className="bg-slate-950 border-t border-slate-800/90 text-slate-400 text-sm">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-12 gap-8">
            {/* Cột 1: Giới thiệu nền tảng DKAL Ticket */}
            <div className="lg:col-span-4 space-y-3">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-emerald-500 flex items-center justify-center">
                  <Ticket className="w-4 h-4 text-slate-950 stroke-[2.5]" />
                </div>
                <span className="font-extrabold text-base text-white">
                  DKAL<span className="text-emerald-400">TICKET</span>
                </span>
              </div>
              <p className="text-xs text-slate-400 leading-relaxed">
                Hệ thống bán vé sự kiện âm nhạc theo khu vực tích hợp trợ lý ảo Chatbot AI (RAG/LLM). Hỗ trợ tìm kiếm đêm nhạc theo tỉnh thành, chọn chỗ trên sơ đồ sân khấu (Zone Map), khóa giữ vé 10 phút và check-in bằng mã QR.
              </p>
              <div className="flex items-center gap-3 pt-1 text-xs text-emerald-400 font-medium">
                <span className="inline-flex items-center gap-1">
                  <ShieldCheck className="w-4 h-4" /> Bảo mật JWT/OAuth
                </span>
                <span className="inline-flex items-center gap-1">
                  <QrCode className="w-4 h-4" /> Vé điện tử QR
                </span>
              </div>
            </div>

            {/* Cột 2: Khu vực sự kiện âm nhạc */}
            <div className="lg:col-span-2 space-y-2.5">
              <h4 className="text-xs font-bold uppercase tracking-wider text-white">
                Khu Vực Sự Kiện
              </h4>
              <ul className="space-y-2 text-xs">
                {REGIONS.map((r) => (
                  <li key={r.id}>
                    <button
                      onClick={() => {
                        setSelectedRegion(r.id);
                        window.scrollTo({ top: 0, behavior: 'smooth' });
                      }}
                      className="hover:text-emerald-400 transition"
                    >
                      • {r.name} ({r.count} show)
                    </button>
                  </li>
                ))}
              </ul>
            </div>

            {/* Cột 3: Điều khoản đặt vé sự kiện [1.2.6] */}
            <div className="lg:col-span-3 space-y-2.5">
              <h4 className="text-xs font-bold uppercase tracking-wider text-white">
                Điều Khoản & Quy Định Đặt Vé
              </h4>
              <ul className="space-y-2 text-xs text-slate-400">
                <li>• Giữ chỗ tạm thời 10 phút kể từ khi chọn khu vực vé trên sơ đồ.</li>
                <li>• Vé điện tử (QR Code) chỉ có giá trị quét check-in 01 lần duy nhất tại cổng.</li>
                <li>• Hỗ trợ thanh toán trực tuyến qua cổng VNPay & Ví MoMo.</li>
                <li>• Chính sách bảo mật thông tin & hoàn tiền khi sự kiện thay đổi lịch.</li>
              </ul>
            </div>

            {/* Cột 4: Thông tin liên hệ Ban Tổ Chức (BTC) & Nhóm dự án DKAL [1.2.6] */}
            <div className="lg:col-span-3 space-y-2.5">
              <h4 className="text-xs font-bold uppercase tracking-wider text-white">
                Liên Hệ Ban Tổ Chức (BTC)
              </h4>
              <div className="space-y-2 text-xs">
                <p className="flex items-center gap-2">
                  <Phone className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                  <span>Hotline hỗ trợ: 1900 6868 (08:00 - 22:00)</span>
                </p>
                <p className="flex items-center gap-2">
                  <Mail className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                  <span>Email BTC: support@dkalticket.vn</span>
                </p>
                <p className="flex items-start gap-2">
                  <MapPin className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                  <span>Đồ án Quản lý dự án CNTT - Nhóm DKAL (Đạt • Khoa • Anh • Lộc)</span>
                </p>
              </div>
            </div>
          </div>

          <div className="mt-8 pt-6 border-t border-slate-900 flex flex-col sm:flex-row items-center justify-between text-xs text-slate-500 gap-2">
            <p>© 2026 DKAL Music Ticket Project (23DTHA1). All rights reserved.</p>
            <p>Nguồn dữ liệu: {dbStatus}</p>
          </div>
        </div>
      </footer>

      {/* =====================================================================
          MODAL SƠ ĐỒ SÂN KHẤU & KHU VỰC VÉ (ZONE MAP PREVIEW - [DKAL-32] & [DKAL-33])
      ====================================================================== */}
      {selectedEventModal && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-700 rounded-2xl max-w-2xl w-full overflow-hidden shadow-2xl">
            <div className="p-4 sm:p-5 border-b border-slate-800 flex items-start justify-between gap-3">
              <div>
                <span className="text-xs font-bold text-emerald-400 uppercase">
                  Sơ đồ khu vực sân khấu (Zone Map) • {selectedEventModal.regionName}
                </span>
                <h3 className="text-lg font-extrabold text-white mt-0.5">
                  {selectedEventModal.title}
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  {selectedEventModal.dateDisplay} — {selectedEventModal.venue}
                </p>
              </div>
              <button
                onClick={() => setSelectedEventModal(null)}
                className="p-1.5 rounded-lg bg-slate-800 text-slate-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 space-y-5">
              {/* Minh họa Sân khấu & các khu vực vé (Zone Map) */}
              <div className="bg-slate-950 border border-slate-800 rounded-xl p-4 text-center space-y-3">
                <div className="mx-auto w-3/4 py-2 rounded-b-3xl bg-gradient-to-r from-emerald-500/30 via-cyan-400/40 to-emerald-500/30 border border-emerald-400/50 text-xs font-extrabold tracking-widest text-emerald-200 uppercase">
                  SÂN KHẤU CHÍNH (MAIN STAGE)
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-2">
                  {selectedEventModal.zones.map((zone) => {
                    const isZoneSoldOut = zone.remaining === 0;
                    const isSelected = selectedZone?.code === zone.code;
                    return (
                      <button
                        key={zone.code}
                        disabled={isZoneSoldOut}
                        onClick={() => !isZoneSoldOut && setSelectedZone(zone)}
                        className={`p-3 rounded-xl border text-left transition ${
                          isZoneSoldOut
                            ? 'bg-slate-900/50 border-slate-800 opacity-50 cursor-not-allowed'
                            : isSelected
                            ? 'bg-emerald-500/15 border-emerald-400 ring-2 ring-emerald-400/30'
                            : 'bg-slate-900 border-slate-800 hover:border-slate-600'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-extrabold text-white">{zone.code}</span>
                          <span
                            className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${
                              isZoneSoldOut
                                ? 'bg-slate-800 text-slate-400'
                                : 'bg-emerald-500/20 text-emerald-300'
                            }`}
                          >
                            {isZoneSoldOut ? 'Hết vé' : `Còn ${zone.remaining} vé`}
                          </span>
                        </div>
                        <p className="text-xs text-slate-300 mt-1 truncate">{zone.name}</p>
                        <p className="text-sm font-extrabold text-emerald-400 mt-1">
                          {formatVND(zone.price)}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Thông tin khu vực đang chọn */}
              {selectedZone && (
                <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                  <div>
                    <p className="text-xs text-slate-400">
                      Khu vực đã chọn:{' '}
                      <strong className="text-white">
                        {selectedZone.name} ({selectedZone.code})
                      </strong>
                    </p>
                    <p className="text-sm font-bold text-emerald-400">
                      Đơn giá: {formatVND(selectedZone.price)} • Giữ chỗ tạm thời 10 phút
                    </p>
                  </div>
                  <button
                    disabled={selectedZone.remaining === 0}
                    onClick={() => {
                      alert(
                        `Đã chọn khu vực ${selectedZone.name} (${formatVND(
                          selectedZone.price
                        )}).\nHệ thống giữ vé trong 10 phút trước khi chuyển sang cổng thanh toán VNPay/MoMo!`
                      );
                      setSelectedEventModal(null);
                    }}
                    className="px-4 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:bg-slate-800 disabled:text-slate-500 text-slate-950 font-bold text-xs shrink-0 transition"
                  >
                    Tiếp tục đặt vé & Giữ chỗ 10p
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
          WIDGET CHATBOT AI TƯ VẤN SỰ KIỆN THEO KHU VỰC (M4 PREVIEW)
      ====================================================================== */}
      <div className="fixed bottom-5 right-5 z-50">
        {isChatOpen ? (
          <div className="w-80 sm:w-96 bg-slate-900 border border-slate-700 rounded-2xl shadow-2xl overflow-hidden flex flex-col">
            <div className="p-3.5 bg-gradient-to-r from-violet-600 to-indigo-600 text-white flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Bot className="w-5 h-5" />
                <div>
                  <h4 className="text-xs font-bold">Trợ Lý Chatbot AI (DKAL)</h4>
                  <p className="text-[10px] text-indigo-200">
                    Tư vấn vé theo khu vực, gu nhạc & ngân sách
                  </p>
                </div>
              </div>
              <button
                onClick={() => setIsChatOpen(false)}
                className="p-1 rounded hover:bg-white/10"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-3 h-72 overflow-y-auto space-y-2.5 bg-slate-950 text-xs">
              {chatMessages.map((m, idx) => (
                <div
                  key={idx}
                  className={`flex ${m.sender === 'user' ? 'justify-end' : 'justify-start'}`}
                >
                  <div
                    className={`max-w-[85%] p-2.5 rounded-xl whitespace-pre-line leading-relaxed ${
                      m.sender === 'user'
                        ? 'bg-emerald-500 text-slate-950 font-semibold'
                        : 'bg-slate-800 text-slate-200 border border-slate-700'
                    }`}
                  >
                    {m.text}
                  </div>
                </div>
              ))}

              {/* Gợi ý câu hỏi FAQ nhanh [DKAL-36] */}
              <div className="pt-2 space-y-1.5">
                <p className="text-[10px] text-slate-500 font-semibold">Câu hỏi gợi ý:</p>
                {CHATBOT_FAQS.map((faq, i) => (
                  <button
                    key={i}
                    onClick={() => handleSendChat(faq.question)}
                    className="block w-full text-left p-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-emerald-300 border border-slate-800 text-[11px] transition"
                  >
                    • {faq.question}
                  </button>
                ))}
              </div>
            </div>

            <div className="p-2.5 bg-slate-900 border-t border-slate-800 flex items-center gap-2">
              <input
                type="text"
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handleSendChat()}
                placeholder="Hỏi giá vé VIP ở SG, Hà Nội, Đà Lạt..."
                className="flex-1 bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-emerald-500"
              />
              <button
                onClick={() => handleSendChat()}
                className="p-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 transition"
              >
                <Send className="w-4 h-4" />
              </button>
            </div>
          </div>
        ) : (
          <button
            onClick={() => setIsChatOpen(true)}
            className="flex items-center gap-2 px-4 py-3 rounded-full bg-gradient-to-r from-violet-600 to-indigo-600 hover:from-violet-500 hover:to-indigo-500 text-white font-bold text-xs shadow-xl shadow-indigo-500/30 transition hover:scale-105"
          >
            <Bot className="w-5 h-5" />
            <span>Hỏi Chatbot AI</span>
          </button>
        )}
      </div>
    </div>
  );
}
