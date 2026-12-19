// [DKAL-36] [1.2.2] Dữ liệu mẫu sự kiện âm nhạc, sơ đồ khu vực, giá vé & bộ câu hỏi FAQ nguồn Chatbot
export const REGIONS = [
  { id: 'ALL', name: 'Toàn quốc', shortName: 'Toàn quốc', count: 12 },
  { id: 'HCM', name: 'TP. Hồ Chí Minh', shortName: 'TP.HCM', aliases: ['SG', 'Sài Gòn', 'TPHCM'], count: 5 },
  { id: 'HN', name: 'Hà Nội', shortName: 'Hà Nội', aliases: ['HN', 'Thủ đô'], count: 3 },
  { id: 'DL', name: 'Đà Lạt', shortName: 'Đà Lạt', aliases: ['Lâm Đồng', 'Đà Lạt'], count: 2 },
  { id: 'DN', name: 'Đà Nẵng', shortName: 'Đà Nẵng', aliases: ['ĐN', 'Miền Trung'], count: 2 },
  { id: 'CT', name: 'Cần Thơ', shortName: 'Cần Thơ', aliases: ['Miền Tây'], count: 0 },
  { id: 'HP', name: 'Hải Phòng', shortName: 'Hải Phòng', aliases: ['Đất Cảng'], count: 0 },
];

// [DKAL-10] Bản đồ khu vực lân cận để gợi ý khi khu vực được chọn chưa có sự kiện mở bán
export const NEARBY_REGIONS = {
  HCM: ['DL', 'DN', 'HN'],
  HN: ['DN', 'DL', 'HCM'],
  DL: ['HCM', 'DN', 'HN'],
  DN: ['DL', 'HN', 'HCM'],
  CT: ['HCM', 'DL', 'DN'],
  HP: ['HN', 'DN', 'HCM'],
};

// [1.2.7] Phân loại danh mục sự kiện âm nhạc trên trang chủ
export const CATEGORIES = [
  { id: 'ALL', name: 'Tất cả dòng nhạc', icon: 'Sparkles' },
  { id: 'LIVE_CONCERT', name: 'Live Concert', icon: 'Mic2' },
  { id: 'ACOUSTIC', name: 'Indie & Acoustic', icon: 'Guitar' },
  { id: 'EDM', name: 'EDM & Festival', icon: 'Disc3' },
  { id: 'RAP_HIPHOP', name: 'Rap & Hip-hop', icon: 'Radio' },
  { id: 'SYMPHONY', name: 'Giao hưởng & Nhạc kịch', icon: 'Music' },
];

// [DKAL-54] [1.2.4] & [1.2.8] Danh sách sự kiện nổi bật theo khu vực kèm thời gian, địa điểm, giá vé từ & trạng thái vé
export const EVENTS_DATA = [
  {
    id: 'EVT-01',
    title: 'ANH TRAI SAY HI CONCERT 2026 - ĐÊM NHẠC ĐỈNH CAO',
    regionId: 'HCM',
    regionName: 'TP. Hồ Chí Minh',
    venue: 'Khu đô thị Vạn Phúc City, TP. Thủ Đức, TP.HCM',
    date: '2026-12-19',
    dateDisplay: '19 Tháng 12, 2026 • 19:00',
    category: 'LIVE_CONCERT',
    categoryName: 'Live Concert',
    minPrice: 800000,
    maxPrice: 4500000,
    status: 'HOT', // HOT | AVAILABLE | ALMOST_FULL | SOLD_OUT
    statusLabel: 'Đang bán chạy',
    featured: true,
    artists: ['HIEUTHUHAI', 'Rhyder', 'Quang Hùng MasterD', 'Isaac', 'Đức Phúc'],
    image: 'https://images.unsplash.com/photo-1540039155733-5bb30b53aa14?auto=format&fit=crop&w=1000&q=80',
    zones: [
      { code: 'VIP-A', name: 'SVIP Standing A', price: 4500000, remaining: 12, color: '#10B981' },
      { code: 'GA-1', name: 'Fanzone GA 1', price: 1800000, remaining: 85, color: '#3B82F6' },
      { code: 'CAT-2', name: 'Khán đài tiêu chuẩn B', price: 800000, remaining: 140, color: '#8B5CF6' }
    ]
  },
  {
    id: 'EVT-02',
    title: 'NHỮNG THÀNH PHỐ MƠ MÀNG - WINTER TOUR HÀ NỘI',
    regionId: 'HN',
    regionName: 'Hà Nội',
    venue: 'Công viên Yên Sở, Hoàng Mai, Hà Nội',
    date: '2026-12-24',
    dateDisplay: '24 Tháng 12, 2026 • 16:30',
    category: 'ACOUSTIC',
    categoryName: 'Indie & Acoustic',
    minPrice: 650000,
    maxPrice: 1500000,
    status: 'AVAILABLE',
    statusLabel: 'Đang mở bán',
    featured: true,
    artists: ['Vũ.', 'Ngọt', 'Chillies', 'Cá Hồi Hoang', 'Tlinh'],
    image: 'https://images.unsplash.com/photo-1459749411175-04bf5292ceea?auto=format&fit=crop&w=1000&q=80',
    zones: [
      { code: 'Mơ-VIP', name: 'Khu vực Mơ Màng (Sát sân khấu)', price: 1500000, remaining: 34, color: '#10B981' },
      { code: 'GA', name: 'Vé đứng tự do (General Admission)', price: 650000, remaining: 210, color: '#3B82F6' }
    ]
  },
  {
    id: 'EVT-03',
    title: 'MÂY LANG THANG ĐÀ LẠT - ĐÊM NHẠC TRÊN ĐỒI THÔNG',
    regionId: 'DL',
    regionName: 'Đà Lạt',
    venue: 'Thung lũng Mây, Phường 7, TP. Đà Lạt',
    date: '2026-12-20',
    dateDisplay: '20 Tháng 12, 2026 • 17:00',
    category: 'ACOUSTIC',
    categoryName: 'Indie & Acoustic',
    minPrice: 500000,
    maxPrice: 2200000,
    status: 'ALMOST_FULL',
    statusLabel: 'Sắp hết vé',
    featured: true,
    artists: ['Hà Anh Tuấn', 'Lê Hiếu', 'Bùi Anh Tuấn'],
    image: 'https://images.unsplash.com/photo-1514525253161-7a46d19cd819?auto=format&fit=crop&w=1000&q=80',
    zones: [
      { code: 'PINE-VIP', name: 'Bàn VIP Thông Reo', price: 2200000, remaining: 4, color: '#F59E0B' },
      { code: 'CLOUD-B', name: 'Khu Săn Mây B', price: 900000, remaining: 18, color: '#3B82F6' },
      { code: 'STD', name: 'Ghế gỗ tiêu chuẩn', price: 500000, remaining: 0, color: '#64748B' }
    ]
  },
  {
    id: 'EVT-04',
    title: 'RAVVOLUTION ASIA EDM FESTIVAL 2026 - SAIGON EDITION',
    regionId: 'HCM',
    regionName: 'TP. Hồ Chí Minh',
    venue: 'SECC Quận 7, TP. Hồ Chí Minh',
    date: '2026-12-26',
    dateDisplay: '26 Tháng 12, 2026 • 15:00',
    category: 'EDM',
    categoryName: 'EDM & Festival',
    minPrice: 950000,
    maxPrice: 5000000,
    status: 'HOT',
    statusLabel: 'Đang bán chạy',
    featured: false,
    artists: ['Martin Garrix', 'Zedd', 'Hoaprox', 'DJ Mie'],
    image: 'https://images.unsplash.com/photo-1470225620780-dba8ba36b745?auto=format&fit=crop&w=1000&q=80',
    zones: [
      { code: 'VVIP', name: 'VVIP Skydeck Table', price: 5000000, remaining: 5, color: '#10B981' },
      { code: 'GA', name: 'Raver Zone GA', price: 950000, remaining: 300, color: '#3B82F6' }
    ]
  },
  {
    id: 'EVT-05',
    title: 'RAP VIỆT ALL-STAR CONCERT 2026 - ĐÊM HỘI HIP-HOP',
    regionId: 'HCM',
    regionName: 'TP. Hồ Chí Minh',
    venue: 'Nhà thi đấu Quân Khu 7, Phú Nhuận, TP.HCM',
    date: '2026-12-28',
    dateDisplay: '28 Tháng 12, 2026 • 19:30',
    category: 'RAP_HIPHOP',
    categoryName: 'Rap & Hip-hop',
    minPrice: 700000,
    maxPrice: 3200000,
    status: 'ALMOST_FULL',
    statusLabel: 'Sắp hết vé',
    featured: false,
    artists: ['Karik', 'Suboi', 'JustaTee', 'B Ray', 'Double2T', 'MCK'],
    image: 'https://images.unsplash.com/photo-1501386761578-eac5c94b800a?auto=format&fit=crop&w=1000&q=80',
    zones: [
      { code: 'RAP-VIP', name: 'Hạng vé VIP Rap Fan', price: 3200000, remaining: 9, color: '#10B981' },
      { code: 'STAND-A', name: 'Khu đứng A', price: 700000, remaining: 42, color: '#3B82F6' }
    ]
  },
  {
    id: 'EVT-06',
    title: 'ĐÀ NẴNG BEACH COUNTDOWN MUSIC FESTIVAL 2027',
    regionId: 'DN',
    regionName: 'Đà Nẵng',
    venue: 'Công viên Biển Đông, Sơn Trà, TP. Đà Nẵng',
    date: '2026-12-31',
    dateDisplay: '31 Tháng 12, 2026 • 20:00',
    category: 'EDM',
    categoryName: 'EDM & Festival',
    minPrice: 450000,
    maxPrice: 2500000,
    status: 'AVAILABLE',
    statusLabel: 'Đang mở bán',
    featured: false,
    artists: ['Sơn Tùng M-TP', 'Tóc Tiên', 'Soobin Hoàng Sơn', 'Mono'],
    image: 'https://images.unsplash.com/photo-1516450360452-9312f5e86fc7?auto=format&fit=crop&w=1000&q=80',
    zones: [
      { code: 'VIP-BEACH', name: 'VIP Lounge Sát Biển', price: 2500000, remaining: 50, color: '#10B981' },
      { code: 'GA-COUPLE', name: 'Khu Đứng Pháo Hoa', price: 450000, remaining: 420, color: '#3B82F6' }
    ]
  },
  {
    id: 'EVT-07',
    title: 'STORII CONCERT 03: VẾT SƯỚT CỦA ÁNH SÁNG - HÀ NỘI',
    regionId: 'HN',
    regionName: 'Hà Nội',
    venue: 'Trung tâm Hội nghị Quốc gia, Nam Từ Liêm, Hà Nội',
    date: '2027-01-03',
    dateDisplay: '03 Tháng 01, 2027 • 20:00',
    category: 'SYMPHONY',
    categoryName: 'Giao hưởng & Nhạc kịch',
    minPrice: 1200000,
    maxPrice: 6000000,
    status: 'SOLD_OUT',
    statusLabel: 'Đã hết vé (Sold Out)',
    featured: false,
    artists: ['Hà Anh Tuấn', 'Đen Vâu', 'Phan Mạnh Quỳnh', 'Dàn nhạc Giao hưởng Việt Nam'],
    image: 'https://images.unsplash.com/photo-1507676184212-d03ab07a01bf?auto=format&fit=crop&w=1000&q=80',
    zones: [
      { code: 'ROSE-VVIP', name: 'Hạng VVIP Rừng Thông', price: 6000000, remaining: 0, color: '#64748B' },
      { code: 'LIGHT-A', name: 'Khán đài A', price: 1200000, remaining: 0, color: '#64748B' }
    ]
  },
  {
    id: 'EVT-08',
    title: 'SOUL OF THE FOREST - ĐÊM ACOUSTIC RỪNG THÔNG ĐÀ LẠT',
    regionId: 'DL',
    regionName: 'Đà Lạt',
    venue: 'Khu du lịch Hồ Tuyền Lâm, TP. Đà Lạt',
    date: '2027-01-05',
    dateDisplay: '05 Tháng 01, 2027 • 18:30',
    category: 'ACOUSTIC',
    categoryName: 'Indie & Acoustic',
    minPrice: 550000,
    maxPrice: 1800000,
    status: 'AVAILABLE',
    statusLabel: 'Đang mở bán',
    featured: false,
    artists: ['Hoàng Dũng', 'Nguyên Hà', 'Thịnh Suy'],
    image: 'https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?auto=format&fit=crop&w=1000&q=80',
    zones: [
      { code: 'FOREST-VIP', name: 'Hạng ghế VIP Hồ Tuyền Lâm', price: 1800000, remaining: 28, color: '#10B981' },
      { code: 'PINE-STD', name: 'Hạng Phổ thông Đồi Thông', price: 550000, remaining: 95, color: '#3B82F6' }
    ]
  },
  {
    id: 'EVT-09',
    title: 'HOZO SUPER FEST 2026 - LỄ HỘI ÂM NHẠC QUỐC TẾ TP.HCM',
    regionId: 'HCM',
    regionName: 'TP. Hồ Chí Minh',
    venue: 'Phố đi bộ Nguyễn Huệ, Quận 1, TP.HCM',
    date: '2026-12-22',
    dateDisplay: '22 Tháng 12, 2026 • 18:00',
    category: 'LIVE_CONCERT',
    categoryName: 'Live Concert',
    minPrice: 350000,
    maxPrice: 1500000,
    status: 'AVAILABLE',
    statusLabel: 'Đang mở bán',
    featured: false,
    artists: ['Mỹ Tâm', 'Binz', 'Wren Evans', 'Grey D'],
    image: 'https://images.unsplash.com/photo-1429962714451-bb934ecdc4ec?auto=format&fit=crop&w=1000&q=80',
    zones: [
      { code: 'VIP-STAGE', name: 'Khu Fanzone Sát Sân Khấu', price: 1500000, remaining: 60, color: '#10B981' },
      { code: 'GA-STREET', name: 'Khu Phố Đi Bộ Tiêu Chuẩn', price: 350000, remaining: 500, color: '#3B82F6' }
    ]
  }
];

// [DKAL-36] Bộ câu hỏi FAQ mẫu & gợi ý Chatbot AI theo khu vực
export const CHATBOT_FAQS = [
  {
    question: 'Ở SG (TP.HCM) cuối tháng 12 có concert nào hot giá dưới 1 triệu?',
    answer: 'Tại TP.HCM (SG), bạn có thể tham khảo 3 sự kiện có hạng vé dưới 1.000.000đ: (1) HOZO Super Fest 2026 tại Phố đi bộ Nguyễn Huệ (vé từ 350.000đ), (2) Rap Việt All-Star Concert tại NTĐ Quân Khu 7 (vé từ 700.000đ - VIP 3.200.000đ), và (3) Anh Trai Say Hi Concert 2026 tại Vạn Phúc City (vé tiêu chuẩn từ 800.000đ - SVIP 4.500.000đ).'
  },
  {
    question: 'Mình thích nhạc Indie/Acoustic nhẹ nhàng ở Đà Lạt hoặc Hà Nội thì đi show nào?',
    answer: 'Với gu nhạc Indie & Acoustic: Nếu ở Hà Nội bạn nên chọn "Những Thành Phố Mơ Màng" (24/12, Công viên Yên Sở, vé từ 650.000đ có Vũ., Ngọt, Chillies). Nếu ở Đà Lạt bạn có "Mây Lang Thang" (20/12, vé từ 500.000đ) và "Soul of the Forest" (05/01/2027 tại Hồ Tuyền Lâm, vé từ 550.000đ).'
  },
  {
    question: 'Quy định giữ chỗ vé 10 phút và nhận vé QR như thế nào?',
    answer: 'Khi bạn chọn khu vực vé trên sơ đồ sân khấu (Zone Map), hệ thống sẽ khóa giữ chỗ tạm thời trong 10 phút để chống đặt trùng. Sau khi thanh toán qua VNPay/MoMo thành công, mã vé điện tử QR sẽ được cấp ngay trong mục "Quản lý vé của tôi" và gửi về Email để quét check-in tại cổng.'
  }
];
