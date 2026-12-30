import React, { useState, useMemo, useEffect, useCallback } from 'react';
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
  LayoutDashboard,
} from 'lucide-react';
import {
  REGIONS as MOCK_REGIONS,
  NEARBY_REGIONS,
  CATEGORIES,
  EVENTS_DATA as MOCK_EVENTS,
  CHATBOT_FAQS,
} from './data/mockEvents';
import EventDetailView from './components/EventDetailView';
import AuthProfileModal from './components/AuthProfileModal';
import ProfilePageView from './components/ProfilePageView';
import { CheckoutView, MyTicketsView } from './components/CheckoutTicketsView';
import AdminDashboardView from './components/AdminDashboardView';

const API = 'http://localhost:5000/api';

const formatVND = (amount) => new Intl.NumberFormat('vi-VN').format(amount || 0) + 'đ';

// [DKAL-11] Chuẩn hóa chuỗi tiếng Việt không dấu để tìm kiếm nhanh & chính xác
const normalizeText = (str = '') =>
  str
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd');

// [DKAL-10] Tính giá vé thấp nhất từ danh sách hạng vé của sự kiện
const getLowestPrice = (event) => {
  if (event?.zones?.length) {
    return Math.min(...event.zones.map((z) => z.price));
  }
  return event?.minPrice || 0;
};

export default function App() {
  // Dữ liệu sự kiện & khu vực từ SQL Server (fallback về mockEvents nếu API chưa bật)
  const [EVENTS_DATA, setEvents] = useState(MOCK_EVENTS);
  const [REGIONS, setRegions] = useState(MOCK_REGIONS);
  const [dbStatus, setDbStatus] = useState('Đang kết nối...');

  // Điều hướng màn hình: 'home' | 'detail' | 'checkout' | 'my-tickets' | 'admin'
  const [activeView, setActiveView] = useState(() =>
    localStorage.getItem('dkal_pending_order') ? 'checkout' : 'home'
  );
  const [selectedEventId, setSelectedEventId] = useState(null);

  // Xác thực & phân quyền 3 vai trò (USER / ORGANIZER / ADMIN)
  const [token, setToken] = useState(() => localStorage.getItem('dkal_token') || '');
  const [currentUser, setCurrentUser] = useState(() => {
    try {
      const saved = localStorage.getItem('dkal_user');
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });
  const [authModalMode, setAuthModalMode] = useState(null); // null | 'login' | 'register' | 'profile'

  // Đơn giữ chỗ 10 phút (lưu localStorage để nhấn F5 không mất đơn & không reset đồng hồ)
  const [pendingOrder, setPendingOrder] = useState(() => {
    try {
      const saved = localStorage.getItem('dkal_pending_order');
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });
  const [loadingHold, setLoadingHold] = useState(false);

  // Quản lý vé của tôi
  const [myTickets, setMyTickets] = useState([]);
  const [loadingTickets, setLoadingTickets] = useState(false);
  const [lastBookingNote, setLastBookingNote] = useState('');

  // Bộ lọc Trang chủ
  const [selectedRegion, setSelectedRegion] = useState('ALL');
  const [selectedCategory, setSelectedCategory] = useState('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [dateFilter, setDateFilter] = useState('');
  const [priceFilter, setPriceFilter] = useState('ALL');

  // Widget Chatbot AI
  const [isChatOpen, setIsChatOpen] = useState(false);
  const [chatInput, setChatInput] = useState('');
  const [chatMessages, setChatMessages] = useState([
    {
      sender: 'bot',
      text: 'Xin chào! Mình là DKAL AI Assistant 🎵. Bạn muốn tìm đêm nhạc/concert ở khu vực nào (TP.HCM/SG, Hà Nội, Đà Lạt, Đà Nẵng), gu nhạc hay ngân sách bao nhiêu?',
    },
  ]);

  // Tải dữ liệu sự kiện & khu vực từ SQL Server
  const fetchEventsAndRegions = useCallback(() => {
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

  useEffect(() => {
    fetchEventsAndRegions();
  }, [fetchEventsAndRegions]);

  // Tải danh sách vé của tôi
  const fetchMyTickets = useCallback(async () => {
    if (!token) return;
    setLoadingTickets(true);
    try {
      const res = await fetch(`${API}/tickets/my`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) setMyTickets(await res.json());
    } finally {
      setLoadingTickets(false);
    }
  }, [token]);

  useEffect(() => {
    if (activeView === 'my-tickets' && token) {
      fetchMyTickets();
    }
  }, [activeView, token, fetchMyTickets]);

  const handleAuthSuccess = (newToken, userObj) => {
    setToken(newToken);
    setCurrentUser(userObj);
    localStorage.setItem('dkal_token', newToken);
    localStorage.setItem('dkal_user', JSON.stringify(userObj));
  };

  const handleLogout = () => {
    setToken('');
    setCurrentUser(null);
    localStorage.removeItem('dkal_token');
    localStorage.removeItem('dkal_user');
    setActiveView('home');
  };

  // Mở trang Chi tiết sự kiện [DKAL-26]
  const openEventDetail = (event) => {
    setSelectedEventId(event.id);
    setActiveView('detail');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Bắt đầu đặt vé & khóa giữ chỗ 10 phút [DKAL-13]
  const handleStartBooking = async (event, zone, quantity) => {
    setLoadingHold(true);
    try {
      const res = await fetch(`${API}/orders/hold`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ eventId: event.id, zoneId: zone.zoneId, quantity }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Không thể giữ chỗ.');
      const orderPayload = { ...data, eventTitle: event.title };
      setPendingOrder(orderPayload);
      localStorage.setItem('dkal_pending_order', JSON.stringify(orderPayload));
      fetchEventsAndRegions();
      setActiveView('checkout');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      alert(err.message);
    } finally {
      setLoadingHold(false);
    }
  };

  // Xác nhận thanh toán thành công -> Sinh vé QR & mở Quản lý vé [DKAL-14, DKAL-56]
  const handlePaySuccess = (payResult) => {
    setPendingOrder(null);
    localStorage.removeItem('dkal_pending_order');
    const emailNote = payResult.emailNotification?.sent
      ? ` Hệ thống đã gửi email tự động kèm mã QR tới ${payResult.emailNotification.to}.`
      : '';
    setLastBookingNote(
      `Đơn hàng ${payResult.orderId} đã thanh toán thành công (Mã GD: ${payResult.transactionRef}). Đã phát hành ${payResult.tickets.length} vé điện tử QR: ${payResult.tickets.join(', ')}.${emailNote}`
    );
    fetchEventsAndRegions();
    fetchMyTickets();
    setActiveView('my-tickets');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Khi đơn giữ chỗ hết hạn 10 phút -> làm mới tồn kho sự kiện
  const handleOrderExpired = useCallback(() => {
    fetchEventsAndRegions();
  }, [fetchEventsAndRegions]);

  // Hủy đơn giữ chỗ 10 phút & hoàn trả vé
  const handleCancelOrder = async (orderId) => {
    try {
      await fetch(`${API}/orders/${orderId}/cancel`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
    } catch {
      // ignore
    }
    setPendingOrder(null);
    localStorage.removeItem('dkal_pending_order');
    fetchEventsAndRegions();
    setActiveView('home');
  };

  const selectedEvent = useMemo(
    () => EVENTS_DATA.find((e) => e.id === selectedEventId) || null,
    [EVENTS_DATA, selectedEventId]
  );

  // [DKAL-11] Lọc danh sách sự kiện trên Trang chủ (kết hợp Từ khóa + Khu vực + Thể loại + Ngày diễn + Mức giá)
  const filteredEvents = useMemo(() => {
    const query = normalizeText(searchQuery.trim());
    return EVENTS_DATA.filter((evt) => {
      const matchRegion = selectedRegion === 'ALL' || evt.regionId === selectedRegion;
      const matchCategory = selectedCategory === 'ALL' || evt.category === selectedCategory;

      const evtDate = evt.date ? String(evt.date).slice(0, 10) : '';
      const matchDate = !dateFilter || evtDate === dateFilter;

      const matchSearch =
        !query ||
        normalizeText(evt.title).includes(query) ||
        normalizeText(evt.venue).includes(query) ||
        normalizeText(evt.regionName).includes(query) ||
        normalizeText(evt.categoryName).includes(query) ||
        evt.artists.some((a) => normalizeText(a).includes(query));

      let matchPrice = true;
      if (priceFilter === 'UNDER_700K') matchPrice = evt.minPrice < 700000;
      else if (priceFilter === '700K_TO_1M') matchPrice = evt.minPrice >= 700000 && evt.minPrice <= 1000000;
      else if (priceFilter === 'ABOVE_1M') matchPrice = evt.minPrice > 1000000;

      return matchRegion && matchCategory && matchDate && matchSearch && matchPrice;
    });
  }, [EVENTS_DATA, selectedRegion, selectedCategory, dateFilter, searchQuery, priceFilter]);

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    document.getElementById('events-section')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const featuredEvents = useMemo(() => EVENTS_DATA.filter((e) => e.featured), [EVENTS_DATA]);

  // [DKAL-10] AC-2: Kiểm tra khu vực có sự kiện mở bán hay chưa & gợi ý sự kiện nổi bật ở khu vực lân cận
  const selectedRegionObj = useMemo(
    () => REGIONS.find((r) => r.id === selectedRegion) || null,
    [REGIONS, selectedRegion]
  );

  const hasOpenEventsInRegion = useMemo(() => {
    if (selectedRegion === 'ALL') return true;
    return EVENTS_DATA.some(
      (evt) => evt.regionId === selectedRegion && evt.status !== 'SOLD_OUT'
    );
  }, [EVENTS_DATA, selectedRegion]);

  const nearbySuggestions = useMemo(() => {
    const nearbyIds = NEARBY_REGIONS[selectedRegion] || [];
    const openEvents = EVENTS_DATA.filter((e) => e.status !== 'SOLD_OUT');
    const prioritized = [];

    for (const rId of nearbyIds) {
      const matches = openEvents
        .filter((e) => e.regionId === rId)
        .sort((a, b) => Number(b.featured) - Number(a.featured));
      prioritized.push(...matches);
    }

    if (prioritized.length === 0) {
      return openEvents
        .filter((e) => e.regionId !== selectedRegion)
        .sort((a, b) => Number(b.featured) - Number(a.featured))
        .slice(0, 3);
    }

    return prioritized.slice(0, 3);
  }, [EVENTS_DATA, selectedRegion]);

  // Xử lý Chatbot AI
  const handleSendChat = (customQuestion) => {
    const questionText = customQuestion || chatInput;
    if (!questionText.trim()) return;
    setChatMessages((prev) => [...prev, { sender: 'user', text: questionText }]);
    if (!customQuestion) setChatInput('');

    const q = questionText.toLowerCase();
    let reply = '';
    if (q.includes('sg') || q.includes('sài gòn') || q.includes('hcm') || q.includes('hồ chí minh')) {
      reply =
        '📍 Tại khu vực TP. Hồ Chí Minh (SG), hiện có 4 sự kiện nổi bật:\n' +
        '1. ANH TRAI SAY HI CONCERT 2026 (19/12): Vé từ 800.000đ | SVIP 4.500.000đ.\n' +
        '2. HOZO SUPER FEST 2026 (22/12): Vé từ 350.000đ - VIP 1.500.000đ.\n' +
        '3. RAVVOLUTION EDM FESTIVAL (26/12): Vé từ 950.000đ - VVIP 5.000.000đ.\n' +
        '4. RAP VIỆT ALL-STAR CONCERT (28/12): Vé từ 700.000đ - VIP 3.200.000đ.';
    } else if (q.includes('hà nội') || q.includes('hn')) {
      reply =
        '📍 Tại Hà Nội có: Những Thành Phố Mơ Màng (24/12, vé từ 650.000đ) và STORII Concert 03 (03/01/2027, đã Sold Out).';
    } else if (q.includes('đà lạt') || q.includes('acoustic') || q.includes('indie')) {
      reply =
        '🌲 Gợi ý Indie/Acoustic Đà Lạt: Mây Lang Thang (20/12, từ 500.000đ) và Soul of the Forest Hồ Tuyền Lâm (05/01/2027, từ 550.000đ).';
    } else if (q.includes('đà nẵng') || q.includes('countdown')) {
      reply =
        '🎆 Tại Đà Nẵng có ĐÀ NẴNG BEACH COUNTDOWN 2027 (31/12, Công viên Biển Đông), giá vé từ 450.000đ - VIP 2.500.000đ.';
    } else {
      const matchedFaq = CHATBOT_FAQS.find((f) => f.question.toLowerCase() === q);
      reply = matchedFaq
        ? matchedFaq.answer
        : 'Bạn có thể chọn nhanh khu vực trên Trang chủ hoặc hỏi mình về giá vé VIP, lịch diễn tại SG, Hà Nội, Đà Lạt, Đà Nẵng nhé!';
    }

    setTimeout(() => {
      setChatMessages((prev) => [...prev, { sender: 'bot', text: reply }]);
    }, 300);
  };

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

  const isStaff = currentUser && (currentUser.role === 'ADMIN' || currentUser.role === 'ORGANIZER');

  return (
    <div className="min-h-screen flex flex-col bg-[#0B0F19] text-slate-100">
      {/* =====================================================================
          HEADER & THANH ĐIỀU HƯỚNG PHÂN QUYỀN 3 VAI TRÒ ([DKAL-34, DKAL-55])
      ====================================================================== */}
      <header className="sticky top-0 z-40 bg-[#0B0F19]/90 backdrop-blur-md border-b border-slate-800/80">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-2">
          {/* Logo */}
          <button
            onClick={() => setActiveView('home')}
            className="flex items-center gap-2.5 text-left"
          >
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-emerald-400 to-cyan-500 flex items-center justify-center shadow-lg shadow-emerald-500/20">
              <Ticket className="w-5 h-5 text-slate-950 stroke-[2.5]" />
            </div>
            <div>
              <span className="font-extrabold text-base sm:text-lg tracking-tight text-white block leading-none">
                DKAL<span className="text-emerald-400">TICKET</span>
              </span>
              <span className="text-[10px] text-slate-400 hidden sm:block">
                Vé âm nhạc theo khu vực & AI
              </span>
            </div>
          </button>

          {/* Menu phân quyền & Bộ lọc khu vực */}
          <div className="flex items-center gap-2">
            {activeView === 'home' && (
              <div className="hidden md:flex items-center bg-slate-900/90 border border-slate-700/80 rounded-xl px-2.5 py-1.5 text-xs">
                <MapPin className="w-3.5 h-3.5 text-emerald-400 mr-1.5 shrink-0" />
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
            )}

            {/* Nếu đang có đơn giữ chỗ 10 phút chưa thanh toán */}
            {pendingOrder && activeView !== 'checkout' && (
              <button
                onClick={() => setActiveView('checkout')}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold bg-amber-500/20 text-amber-300 border border-amber-500/40 hover:bg-amber-500/30 transition"
              >
                <Clock className="w-3.5 h-3.5" />
                <span>Đơn đang giữ</span>
              </button>
            )}

            {/* Menu theo vai trò: Khách hàng thấy Vé của tôi */}
            {currentUser && (
              <button
                onClick={() => setActiveView('my-tickets')}
                className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold transition ${
                  activeView === 'my-tickets'
                    ? 'bg-emerald-500 text-slate-950'
                    : 'bg-slate-800/90 hover:bg-slate-700 text-slate-200 border border-slate-700'
                }`}
              >
                <QrCode className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Vé của tôi</span>
              </button>
            )}

            {/* Menu theo vai trò: Chỉ ADMIN & ORGANIZER mới thấy Dashboard */}
            {isStaff && (
              <button
                onClick={() => setActiveView('admin')}
                className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold transition ${
                  activeView === 'admin'
                    ? 'bg-violet-500 text-white'
                    : 'bg-violet-500/20 hover:bg-violet-500/30 text-violet-200 border border-violet-500/40'
                }`}
              >
                <LayoutDashboard className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">
                  {currentUser.role === 'ADMIN' ? 'Admin' : 'Organizer'}
                </span>
              </button>
            )}

            {/* Nút Tài khoản / Đăng nhập */}
            {currentUser ? (
              <button
                onClick={() => setActiveView('profile')}
                className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs font-bold transition ${
                  activeView === 'profile'
                    ? 'bg-emerald-500 text-slate-950'
                    : 'bg-slate-800 hover:bg-slate-700 text-white border border-slate-700'
                }`}
              >
                <span className="w-6 h-6 rounded-full bg-emerald-400 text-slate-950 font-extrabold flex items-center justify-center text-[11px]">
                  {currentUser.fullName?.charAt(0)?.toUpperCase() || 'U'}
                </span>
                <span className="hidden lg:inline max-w-[120px] truncate">
                  {currentUser.fullName}
                </span>
              </button>
            ) : (
              <button
                onClick={() => setAuthModalMode('login')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-emerald-500 hover:bg-emerald-400 text-slate-950 transition"
              >
                <User className="w-4 h-4" />
                <span>Đăng nhập</span>
              </button>
            )}
          </div>
        </div>
      </header>

      {/* =====================================================================
          PHẦN NỘI DUNG CHÍNH THEO MÀN HÌNH ĐANG CHỌN
      ====================================================================== */}
      <div className="flex-1">
        {activeView === 'detail' && selectedEvent ? (
          <EventDetailView
            event={selectedEvent}
            onBack={() => setActiveView('home')}
            onStartBooking={handleStartBooking}
            currentUser={currentUser}
            onOpenAuth={(m) => setAuthModalMode(m)}
            loadingHold={loadingHold}
          />
        ) : activeView === 'checkout' && pendingOrder ? (
          <CheckoutView
            pendingOrder={pendingOrder}
            onPaySuccess={handlePaySuccess}
            onCancelOrder={handleCancelOrder}
            onOrderExpired={handleOrderExpired}
            apiUrl={API}
            token={token}
          />
        ) : activeView === 'my-tickets' && currentUser ? (
          <MyTicketsView
            tickets={myTickets}
            loading={loadingTickets}
            onBack={() => setActiveView('home')}
            lastNotification={lastBookingNote}
            apiUrl={API}
            token={token}
            onRefreshTickets={fetchMyTickets}
          />
        ) : activeView === 'profile' && currentUser ? (
          <ProfilePageView
            apiUrl={API}
            token={token}
            currentUser={currentUser}
            regions={REGIONS}
            onAuthSuccess={handleAuthSuccess}
            onLogout={handleLogout}
            onBack={() => setActiveView('home')}
            onGoMyTickets={() => setActiveView('my-tickets')}
            onGoAdmin={() => setActiveView('admin')}
          />
        ) : activeView === 'admin' && isStaff ? (
          <AdminDashboardView
            apiUrl={API}
            token={token}
            currentUser={currentUser}
            events={EVENTS_DATA}
            regions={REGIONS}
            categories={CATEGORIES}
            onRefreshEvents={fetchEventsAndRegions}
            onBack={() => setActiveView('home')}
          />
        ) : (
          <>
            {/* HERO BANNER TRANG CHỦ */}
            <section className="relative overflow-hidden border-b border-slate-800/80 bg-gradient-to-b from-slate-900 via-[#0B0F19] to-[#0B0F19] pt-8 pb-12">
              <div className="absolute -top-24 left-1/4 w-96 h-96 bg-emerald-500/15 rounded-full blur-3xl pointer-events-none" />
              <div className="absolute top-10 right-1/4 w-96 h-96 bg-violet-600/15 rounded-full blur-3xl pointer-events-none" />

              <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative">
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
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
                      <strong className="text-white">TP.HCM, Hà Nội, Đà Lạt, Đà Nẵng</strong>. Chọn vị trí trực quan trên sơ đồ sân khấu (Zone Map), giữ vé 10 phút và nhận vé điện tử QR tức thì.
                    </p>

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
                              <MapPin
                                className={`w-3.5 h-3.5 ${
                                  active ? 'text-slate-950' : 'text-emerald-400'
                                }`}
                              />
                              <span>{region.shortName}</span>
                              <span
                                className={`text-[11px] px-1.5 rounded-full ${
                                  active
                                    ? 'bg-slate-950/20 text-slate-950 font-bold'
                                    : 'bg-slate-800 text-slate-400'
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

                  {/* Hero Spotlight */}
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
                            onClick={() => openEventDetail(featuredEvents[0])}
                            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold bg-emerald-500 hover:bg-emerald-400 text-slate-950 transition shrink-0"
                          >
                            <span>Xem chi tiết & Đặt vé</span>
                            <ChevronRight className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                {/* THANH TÌM KIẾM & BỘ LỌC KHU VỰC */}
                <form
                  onSubmit={handleSearchSubmit}
                  className="mt-8 p-3 sm:p-4 rounded-2xl bg-slate-900/95 border border-slate-800 shadow-xl"
                >
                  <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
                    <div className="md:col-span-4 relative flex gap-2">
                      <div className="relative flex-1">
                        <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                        <input
                          type="text"
                          value={searchQuery}
                          onChange={(e) => setSearchQuery(e.target.value)}
                          placeholder="Tìm tên show, nghệ sĩ (Hà Anh Tuấn, HIEUTHUHAI...)..."
                          className="w-full pl-10 pr-8 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500"
                        />
                        {searchQuery && (
                          <button
                            type="button"
                            onClick={() => setSearchQuery('')}
                            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                      <button
                        type="submit"
                        className="px-4 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs sm:text-sm transition shrink-0"
                      >
                        Tìm kiếm
                      </button>
                    </div>

                    <div className="md:col-span-2 flex items-center bg-slate-950 border border-slate-800 rounded-xl px-3 py-2.5">
                      <MapPin className="w-4 h-4 text-emerald-400 mr-2 shrink-0" />
                      <select
                        aria-label="Bộ lọc khu vực trang chủ"
                        value={selectedRegion}
                        onChange={(e) => setSelectedRegion(e.target.value)}
                        className="w-full bg-transparent text-sm text-white focus:outline-none cursor-pointer"
                      >
                        {REGIONS.map((reg) => (
                          <option key={reg.id} value={reg.id} className="bg-slate-900">
                            {reg.name}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="md:col-span-2 flex items-center bg-slate-950 border border-slate-800 rounded-xl px-3 py-2.5">
                      <Calendar className="w-4 h-4 text-emerald-400 mr-2 shrink-0" />
                      <input
                        type="date"
                        aria-label="Bộ lọc ngày diễn"
                        value={dateFilter}
                        onChange={(e) => setDateFilter(e.target.value)}
                        className="w-full bg-transparent text-xs sm:text-sm text-white focus:outline-none cursor-pointer [color-scheme:dark]"
                      />
                    </div>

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

                    <div className="md:col-span-1 flex items-center justify-center">
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedRegion('ALL');
                          setSelectedCategory('ALL');
                          setSearchQuery('');
                          setDateFilter('');
                          setPriceFilter('ALL');
                        }}
                        className="w-full h-full py-2.5 px-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-300 transition"
                      >
                        Đặt lại
                      </button>
                    </div>
                  </div>

                  {/* PHÂN LOẠI DÒNG NHẠC */}
                  <div className="mt-3 pt-3 border-t border-slate-800/80 flex items-center gap-2 overflow-x-auto pb-1">
                    <span className="text-xs font-semibold text-slate-400 shrink-0 mr-1">
                      Dòng nhạc:
                    </span>
                    {CATEGORIES.map((cat) => {
                      const active = selectedCategory === cat.id;
                      return (
                        <button
                          key={cat.id}
                          type="button"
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
                </form>
              </div>
            </section>

            {/* DANH SÁCH THẺ SỰ KIỆN */}
            <main id="events-section" className="max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-10">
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
                    • Nhấn vào sự kiện để mở trang Chi tiết & Sơ đồ khu vực vé
                  </p>
                </div>
              </div>

              {filteredEvents.length === 0 ? (
                <div className="space-y-6">
                  <div className="rounded-2xl border border-amber-500/30 bg-slate-900/70 p-8 sm:p-10 text-center">
                    <div className="w-12 h-12 rounded-2xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center mx-auto mb-3">
                      <MapPin className="w-6 h-6 text-amber-400" />
                    </div>
                    <h3 className="text-lg sm:text-xl font-bold text-white">
                      {selectedRegion !== 'ALL' && !hasOpenEventsInRegion
                        ? `Khu vực ${selectedRegionObj?.name || selectedRegion} hiện chưa có sự kiện mở bán`
                        : `Không tìm thấy sự kiện phù hợp tại ${selectedRegionObj?.name || 'khu vực đã chọn'}`}
                    </h3>
                    <p className="text-sm text-slate-400 mt-1.5 max-w-xl mx-auto">
                      {selectedRegion !== 'ALL' && !hasOpenEventsInRegion
                        ? 'Hiện tại chưa có đêm nhạc nào đang mở bán ở tỉnh/thành phố này. Bạn có thể tham khảo các sự kiện nổi bật ở khu vực lân cận bên dưới.'
                        : 'Thử thay đổi bộ lọc dòng nhạc, khoảng giá hoặc xem các sự kiện nổi bật ở khu vực lân cận bên dưới.'}
                    </p>
                    <button
                      onClick={() => {
                        setSelectedRegion('ALL');
                        setSelectedCategory('ALL');
                        setSearchQuery('');
                        setDateFilter('');
                        setPriceFilter('ALL');
                      }}
                      className="mt-4 px-4 py-2 rounded-xl bg-emerald-500 text-slate-950 font-bold text-sm hover:bg-emerald-400 transition"
                    >
                      Xem tất cả sự kiện toàn quốc
                    </button>
                  </div>

                  {nearbySuggestions.length > 0 && (
                    <div>
                      <div className="flex items-center justify-between mb-4">
                        <div className="flex items-center gap-2">
                          <Sparkles className="w-4 h-4 text-emerald-400" />
                          <h4 className="text-base sm:text-lg font-bold text-white">
                            Gợi ý sự kiện nổi bật ở khu vực lân cận
                          </h4>
                        </div>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
                        {nearbySuggestions.map((evt) => (
                          <article
                            key={evt.id}
                            className="group rounded-2xl overflow-hidden bg-slate-900/80 border border-slate-800 hover:border-emerald-500/50 transition flex flex-col"
                          >
                            <div
                              onClick={() => openEventDetail(evt)}
                              className="relative h-40 overflow-hidden bg-slate-950 cursor-pointer"
                            >
                              <img
                                src={evt.image}
                                alt={evt.title}
                                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                              />
                              <div className="absolute inset-0 bg-gradient-to-t from-slate-950 via-transparent to-black/30" />
                              <div className="absolute top-2.5 left-2.5">
                                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold bg-slate-950/85 text-emerald-400 border border-slate-700/80">
                                  <MapPin className="w-3 h-3" />
                                  {evt.regionName}
                                </span>
                              </div>
                            </div>
                            <div className="p-4 flex-1 flex flex-col justify-between">
                              <div>
                                <h5
                                  onClick={() => openEventDetail(evt)}
                                  className="font-bold text-sm sm:text-base text-white group-hover:text-emerald-400 transition line-clamp-2 cursor-pointer"
                                >
                                  {evt.title}
                                </h5>
                                <p className="text-xs text-slate-400 mt-1.5 flex items-center gap-1.5">
                                  <Calendar className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                                  <span className="truncate">{evt.dateDisplay}</span>
                                </p>
                              </div>
                              <div className="mt-3 pt-3 border-t border-slate-800 flex items-center justify-between gap-2">
                                <div>
                                  <span className="text-[11px] text-slate-400 block">Giá vé từ</span>
                                  <span className="text-sm font-extrabold text-emerald-400">
                                    {formatVND(getLowestPrice(evt))}
                                  </span>
                                </div>
                                <button
                                  onClick={() => setSelectedRegion(evt.regionId)}
                                  className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-800 hover:bg-emerald-500 hover:text-slate-950 text-slate-200 transition"
                                >
                                  Xem khu vực này
                                </button>
                              </div>
                            </div>
                          </article>
                        ))}
                      </div>
                    </div>
                  )}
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
                        <div
                          onClick={() => openEventDetail(event)}
                          className="relative h-48 overflow-hidden bg-slate-950 cursor-pointer"
                        >
                          <img
                            src={event.image}
                            alt={event.title}
                            className={`w-full h-full object-cover group-hover:scale-105 transition-transform duration-500 ${
                              isSoldOut ? 'grayscale opacity-75' : ''
                            }`}
                          />
                          <div className="absolute inset-0 bg-gradient-to-t from-slate-950 via-transparent to-black/30" />
                          <div className="absolute top-3 left-3">
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold bg-slate-950/85 text-emerald-400 backdrop-blur-md border border-slate-700/80">
                              <MapPin className="w-3.5 h-3.5" />
                              {event.regionName}
                            </span>
                          </div>
                          <div className="absolute top-3 right-3">
                            {getStatusBadge(event.status, event.statusLabel)}
                          </div>
                          <div className="absolute bottom-2.5 left-3">
                            <span className="px-2 py-0.5 rounded text-[11px] font-semibold bg-slate-900/90 text-slate-300 border border-slate-700">
                              {event.categoryName}
                            </span>
                          </div>
                        </div>

                        <div className="p-4 sm:p-5 flex-1 flex flex-col justify-between min-w-0">
                          <div>
                            <h3
                              onClick={() => openEventDetail(event)}
                              title={event.title}
                              className="font-bold text-base sm:text-lg text-white group-hover:text-emerald-400 transition line-clamp-2 break-words leading-snug min-h-[2.75rem] cursor-pointer"
                            >
                              {event.title}
                            </h3>
                            <p className="text-xs text-slate-400 mt-1.5 truncate">
                              <span className="text-slate-500">Lineup:</span>{' '}
                              <span className="text-slate-300 font-medium">
                                {event.artists.join(', ')}
                              </span>
                            </p>
                            <div className="mt-3 space-y-1.5 text-xs text-slate-300">
                              <div className="flex items-center gap-2">
                                <Calendar className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                                <span className="truncate">{event.dateDisplay}</span>
                              </div>
                              <div className="flex items-start gap-2">
                                <MapPin className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                                <span className="line-clamp-1 break-words text-slate-400">
                                  {event.venue}
                                </span>
                              </div>
                            </div>
                          </div>

                          <div className="mt-4 pt-3.5 border-t border-slate-800/80 flex items-center justify-between gap-2">
                            <div>
                              <span className="text-[11px] text-slate-400 block">Giá vé từ</span>
                              <span className="text-base sm:text-lg font-extrabold text-emerald-400">
                                {formatVND(getLowestPrice(event))}
                              </span>
                            </div>

                            <button
                              onClick={() => openEventDetail(event)}
                              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition shrink-0 ${
                                isSoldOut
                                  ? 'bg-slate-800 text-slate-400 hover:bg-slate-700'
                                  : 'bg-emerald-500 hover:bg-emerald-400 text-slate-950 shadow-md shadow-emerald-500/15'
                              }`}
                            >
                              <Ticket className="w-3.5 h-3.5" />
                              <span>{isSoldOut ? 'Xem chi tiết' : 'Đặt vé ngay'}</span>
                            </button>
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </main>
          </>
        )}
      </div>

      {/* FOOTER */}
      <footer className="bg-slate-950 border-t border-slate-800/90 text-slate-400 text-sm">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-12 gap-8">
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
                Hệ thống bán vé sự kiện âm nhạc theo khu vực tích hợp trợ lý ảo Chatbot AI. Hỗ trợ chọn chỗ trên sơ đồ sân khấu (Zone Map), khóa giữ vé 10 phút và check-in bằng mã QR.
              </p>
              <div className="flex items-center gap-3 pt-1 text-xs text-emerald-400 font-medium">
                <span className="inline-flex items-center gap-1">
                  <ShieldCheck className="w-4 h-4" /> Bảo mật RBAC
                </span>
                <span className="inline-flex items-center gap-1">
                  <QrCode className="w-4 h-4" /> Vé điện tử QR
                </span>
              </div>
            </div>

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
                        setActiveView('home');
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

            <div className="lg:col-span-3 space-y-2.5">
              <h4 className="text-xs font-bold uppercase tracking-wider text-white">
                Điều Khoản & Quy Định Đặt Vé
              </h4>
              <ul className="space-y-2 text-xs text-slate-400">
                <li>• Giữ chỗ tạm thời 10 phút kể từ khi chọn khu vực vé trên sơ đồ.</li>
                <li>• Vé điện tử (QR Code) chỉ có giá trị quét check-in 01 lần duy nhất tại cổng.</li>
                <li>• Hỗ trợ thanh toán trực tuyến qua cổng VNPay & Ví MoMo.</li>
              </ul>
            </div>

            <div className="lg:col-span-3 space-y-2.5">
              <h4 className="text-xs font-bold uppercase tracking-wider text-white">
                Liên Hệ Ban Tổ Chức (BTC)
              </h4>
              <div className="space-y-2 text-xs">
                <p className="flex items-center gap-2">
                  <Phone className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                  <span>Hotline: 1900 6868 (08:00 - 22:00)</span>
                </p>
                <p className="flex items-center gap-2">
                  <Mail className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                  <span>Email BTC: support@dkalticket.vn</span>
                </p>
                <p className="flex items-start gap-2">
                  <MapPin className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                  <span>Đồ án QLDA CNTT - Nhóm DKAL (Đạt • Khoa • Anh • Lộc)</span>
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

      {/* MODAL ĐĂNG NHẬP / ĐĂNG KÝ / HỒ SƠ CÁ NHÂN */}
      {authModalMode && (
        <AuthProfileModal
          mode={authModalMode}
          onClose={() => setAuthModalMode(null)}
          apiUrl={API}
          regions={REGIONS}
          currentUser={currentUser}
          token={token}
          onAuthSuccess={handleAuthSuccess}
          onLogout={handleLogout}
        />
      )}

      {/* WIDGET CHATBOT AI */}
      <div className="fixed bottom-5 right-5 z-40">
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
              <button onClick={() => setIsChatOpen(false)} className="p-1 rounded hover:bg-white/10">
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
