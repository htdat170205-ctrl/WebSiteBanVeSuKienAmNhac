// [DKAL-24] Service Chatbot AI kiến trúc RAG (Retrieval-Augmented Generation) + LLM + Guardrails chống ảo giác
// - Truy xuất dữ liệu trực tiếp từ SQL Server (Events, Zones, EventArtists, Regions, Categories)
// - Chuẩn hóa từ viết tắt khu vực (SG/Sài Gòn/HCM -> TP. Hồ Chí Minh, HN -> Hà Nội, ĐN -> Đà Nẵng, ĐL -> Đà Lạt)
// - Hỗ trợ gọi LLM thật (Gemini API khi có GEMINI_API_KEY) và tự động fallback về bộ tổng hợp RAG nội bộ (100% chính xác theo DB)

const REGION_ALIASES = [
  {
    regionId: 'HCM',
    canonicalName: 'TP. Hồ Chí Minh',
    aliases: [
      'tp.hcm',
      'tphcm',
      'tp hcm',
      'ho chi minh',
      'thanh pho ho chi minh',
      'sai gon',
      'saigon',
      'sg',
      'hcm',
      'mien nam',
      'thu duc',
      'van phuc',
      'nguyen hue',
      'secc',
      'quan 7',
      'quan 1',
      'quan khu 7',
      'phu nhuan',
    ],
  },
  {
    regionId: 'HN',
    canonicalName: 'Hà Nội',
    aliases: [
      'ha noi',
      'hanoi',
      'hn',
      'thu do',
      'mien bac',
      'yen so',
      'hoang mai',
      'nam tu liem',
      'hoi nghi quoc gia',
    ],
  },
  {
    regionId: 'DL',
    canonicalName: 'Đà Lạt',
    aliases: [
      'da lat',
      'dalat',
      'dl',
      'lam dong',
      'doi thong',
      'tuyen lam',
      'thung lung may',
      'tay nguyen',
    ],
  },
  {
    regionId: 'DN',
    canonicalName: 'Đà Nẵng',
    aliases: [
      'da nang',
      'danang',
      'dn',
      'mien trung',
      'bien dong',
      'son tra',
    ],
  },
];

// Danh sách khu vực chưa có trên hệ thống (phục vụ Guardrail chống ảo giác)
const UNSUPPORTED_LOCATIONS = [
  { key: 'can tho', label: 'Cần Thơ' },
  { key: 'hai phong', label: 'Hải Phòng' },
  { key: 'nha trang', label: 'Nha Trang' },
  { key: 'khanh hoa', label: 'Khánh Hòa' },
  { key: 'vung tau', label: 'Vũng Tàu' },
  { key: 'phu quoc', label: 'Phú Quốc' },
  { key: 'hue', label: 'Huế' },
  { key: 'quy nhon', label: 'Quy Nhơn' },
  { key: 'binh duong', label: 'Bình Dương' },
  { key: 'dong nai', label: 'Đồng Nai' },
  { key: 'bien hoa', label: 'Biên Hòa' },
  { key: 'singapore', label: 'Singapore' },
  { key: 'thai lan', label: 'Thái Lan' },
  { key: 'bangkok', label: 'Bangkok' },
  { key: 'han quoc', label: 'Hàn Quốc' },
  { key: 'seoul', label: 'Seoul' },
  { key: 'nhat ban', label: 'Nhật Bản' },
  { key: 'tokyo', label: 'Tokyo' },
];

// Danh sách nghệ sĩ quốc tế/không thuộc lịch diễn hiện tại (tránh ảo giác)
const KNOWN_EXTERNAL_ARTISTS = [
  'blackpink',
  'taylor swift',
  'bts',
  'coldplay',
  'bruno mars',
  'adele',
  'justin bieber',
  'charlie puth',
  'westlife',
  'ed sheeran',
  'g-dragon',
  'gdragon',
  '2ne1',
  'bigbang',
  'maroon 5',
  'billie eilish',
  'ariana grande',
  'the weeknd',
];

const CATEGORY_ALIASES = [
  {
    categoryId: 'LIVE_CONCERT',
    name: 'Live Concert',
    keywords: ['live concert', 'nhac tre', 'pop', 'hozo', 'anh trai'],
  },
  {
    categoryId: 'ACOUSTIC',
    name: 'Indie & Acoustic',
    keywords: ['acoustic', 'indie', 'nhe nhang', 'chill', 'ballad', 'lang man', 'nhac nhe', 'may lang thang', 'mo mang'],
  },
  {
    categoryId: 'EDM',
    name: 'EDM & Festival',
    keywords: ['edm', 'festival', 'dj', 'rave', 'soi dong', 'quay', 'countdown', 'phao hoa', 'nhac dien tu', 'ravvolution'],
  },
  {
    categoryId: 'RAP_HIPHOP',
    name: 'Rap & Hip-hop',
    keywords: ['rap', 'hiphop', 'hip-hop', 'hip hop', 'underground', 'rap viet'],
  },
  {
    categoryId: 'SYMPHONY',
    name: 'Giao hưởng & Nhạc kịch',
    keywords: ['giao huong', 'symphony', 'nhac kich', 'co dien', 'classic', 'dan nhac', 'storii'],
  },
];

// Kho tri thức chính sách & quy trình đặt vé (RAG Policy Documents)
const POLICY_DOCS = [
  {
    id: 'POL-HOLD',
    title: 'Quy định giữ chỗ tạm thời 10 phút',
    keywords: ['giu cho', '10 phut', '10p', 'het han', 'khoa ve', 'trung ve', 'dong ho', 'f5', 'tai lai trang'],
    answer:
      '⏱️ **Quy định giữ chỗ tạm thời 10 phút tại DKAL Ticket:**\n' +
      '• Ngay khi bạn chọn khu vực vé trên sơ đồ sân khấu (Zone Map) và bấm giữ chỗ, hệ thống sẽ trừ tạm số ghế trên SQL Server trong đúng **10 phút** để chống đặt trùng vé.\n' +
      '• Nếu bạn nhấn F5 tải lại trang khi đang thanh toán, đơn giữ chỗ và đồng hồ đếm ngược vẫn được giữ nguyên (không bị reset).\n' +
      '• Quá 10 phút chưa thanh toán, đơn tự động chuyển trạng thái **Hết hạn (EXPIRED)** và hoàn trả vé về kho.',
  },
  {
    id: 'POL-PAYMENT',
    title: 'Phương thức thanh toán VNPay & MoMo',
    keywords: ['thanh toan', 'vnpay', 'momo', 'chuyen khoan', 'the ngan hang', 'vi dien tu', 'tra tien', 'hoa don'],
    answer:
      '💳 **Thanh toán trực tuyến trên DKAL Ticket:**\n' +
      '• Hệ thống hỗ trợ thanh toán trực tuyến qua **Cổng VNPay** và **Ví MoMo** ngay trong thời gian giữ chỗ 10 phút.\n' +
      '• Sau khi thanh toán thành công, hệ thống ghi nhận mã giao dịch (`TransactionRef`), phát hành vé điện tử QR tức thì và lưu vào mục **Vé của tôi**.',
  },
  {
    id: 'POL-QR',
    title: 'Vé điện tử QR & Check-in tại cổng',
    keywords: ['ma qr', 've qr', 'check-in', 'checkin', 'soat ve', 'tai anh', 'tai ve', 'png', 've dien tu', 'cong soat ve'],
    answer:
      '🎫 **Vé điện tử QR & Quy trình Check-in:**\n' +
      '• Mỗi vé sau khi thanh toán có một mã QR duy nhất (dạng `DKAL-...`) hiển thị trong trang **Vé của tôi**.\n' +
      '• Bạn có thể bấm **Phóng to QR** để đưa nhân viên quét tại cổng hoặc bấm **Tải PNG** để lưu ảnh vé chất lượng cao về máy.\n' +
      '• Mỗi mã QR chỉ có giá trị **check-in 01 lần duy nhất**; nếu quét lần 2 hệ thống sẽ cảnh báo chống gian lận.',
  },
  {
    id: 'POL-REFUND',
    title: 'Chính sách hủy đơn, đổi trả & liên hệ BTC',
    keywords: ['hoan ve', 'huy ve', 'doi ve', 'tra ve', 'hoan tien', 'hotline', 'lien he', 'ho tro', 'btc', 'ban to chuc', 'email'],
    answer:
      '📞 **Chính sách hủy đơn & Hỗ trợ khách hàng:**\n' +
      '• Bạn có thể chủ động bấm **Hủy đơn** khi đơn vẫn đang ở bước giữ chỗ 10 phút (`PENDING`), vé sẽ được hoàn ngay về kho.\n' +
      '• Với vé đã thanh toán và phát hành mã QR, hệ thống không hỗ trợ tự hủy trực tuyến để đảm bảo công bằng chống đầu cơ.\n' +
      '• Cần hỗ trợ đặc biệt, vui lòng liên hệ Ban Tổ Chức: Hotline **1900 6868** (08:00 - 22:00) hoặc Email **support@dkalticket.vn**.',
  },
  {
    id: 'POL-BOOKING',
    title: 'Hướng dẫn các bước đặt vé & chọn Zone Map',
    keywords: ['cach dat ve', 'huong dan dat ve', 'mua ve nhu the nao', 'dat ve sao', 'so do san khau', 'zone map', 'chon cho', 'chon ghe'],
    answer:
      '🗺️ **Hướng dẫn đặt vé nhanh trên DKAL Ticket (4 bước):**\n' +
      '1. Chọn khu vực (TP.HCM, Hà Nội, Đà Lạt, Đà Nẵng) và nhấn vào sự kiện bạn muốn tham dự.\n' +
      '2. Xem **Sơ đồ sân khấu (Zone Map)**, lọc hạng vé còn chỗ và chọn khu vực + số lượng (tối đa 6 vé/đơn).\n' +
      '3. Đăng nhập tài khoản, bấm **Giữ chỗ 10 phút** và thanh toán qua **VNPay** hoặc **MoMo**.\n' +
      '4. Nhận vé điện tử QR ngay tại mục **Vé của tôi** và tải file PNG nếu cần.',
  },
];

// Từ khóa ngoài phạm vi (phục vụ Guardrail chống ảo giác / lạc đề)
const OFF_TOPIC_PATTERNS = [
  /\b(thoi tiet|du bao thoi tiet|troi mua|nhiet do)\b/,
  /\b(bong da|world cup|ngoai hang anh|ty so|mu vs|real madrid)\b/,
  /\b(chung khoan|bitcoin|crypto|forex|gia vang|dau tu tai chinh)\b/,
  /\b(nau an|cong thuc nau|mon an|tra sua|pho bo)\b/,
  /\b(code python|viet code|giai toan|phuong trinh|tich phan|dao ham|bai tap toan)\b/,
  /\b(chinh tri|bau cu|tong thong|chien tranh)\b/,
  /\b(chua benh|thuoc tay|kham benh|bac si|trieu chung)\b/,
  /\b(ve may bay|dat phong khach san|dat ve tau|ve xe khach)\b/,
];

// Chuẩn hóa chuỗi tiếng Việt: bỏ dấu, chuyển chữ thường, gộp khoảng trắng
export function normalizeText(input = '') {
  return String(input)
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/[^a-z0-9.\s/-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function formatVND(amount) {
  return new Intl.NumberFormat('vi-VN').format(Number(amount) || 0) + 'đ';
}

function escapeRegExp(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function hasAlias(normText, alias) {
  const normAlias = normalizeText(alias);
  if (!normAlias) return false;
  // Đối với viết tắt ngắn (sg, hn, dn, dl, hcm) bắt buộc khớp theo ranh giới từ để tránh nhầm từ khác
  if (normAlias.length <= 3) {
    const re = new RegExp(`(^|\\s|/|-)${escapeRegExp(normAlias)}($|\\s|/|-|\\.)`, 'i');
    return re.test(normText);
  }
  return normText.includes(normAlias);
}

// Parse ngân sách từ câu hỏi tiếng Việt (VD: "dưới 1 triệu", "duoi 700k", "dưới 1.000.000đ", "từ 500k đến 2tr", "trên 1.5 triệu")
export function parseBudget(normText) {
  const toVnd = (numStr, unit) => {
    const cleaned = String(numStr).trim();
    const isGroupedThousands = /^\d{1,3}([.,]\d{3})+$/.test(cleaned);
    const val = isGroupedThousands
      ? parseInt(cleaned.replace(/[.,]/g, ''), 10)
      : parseFloat(cleaned.replace(',', '.'));
    if (Number.isNaN(val)) return null;
    if (!unit) return val >= 10000 ? val : null;
    if (/^(tr|trieu|m)$/i.test(unit)) return Math.round(val * 1_000_000);
    if (/^(k|nghin|ngan)$/i.test(unit)) return Math.round(val * 1_000);
    if (/^(d|dong|vnd)$/i.test(unit)) return Math.round(val);
    return null;
  };

  const numPattern = '(\\d{1,3}(?:[.,]\\d{3})+|\\d+(?:[.,]\\d+)?)';

  // Trường hợp khoảng giá: "tu 500k den 1.5tr"
  const rangeMatch = normText.match(
    new RegExp(
      `(?:tu|khoang)\\s*${numPattern}\\s*(tr|trieu|m|k|nghin|ngan|d|dong|vnd)?\\s*(?:den|toi|-)\\s*${numPattern}\\s*(tr|trieu|m|k|nghin|ngan|d|dong|vnd)?`
    )
  );
  if (rangeMatch) {
    const minBudget = toVnd(rangeMatch[1], rangeMatch[2] || rangeMatch[4]);
    const maxBudget = toVnd(rangeMatch[3], rangeMatch[4]);
    if (minBudget !== null && maxBudget !== null) {
      return { minBudget: Math.min(minBudget, maxBudget), maxBudget: Math.max(minBudget, maxBudget) };
    }
  }

  // Dưới X: "duoi 1 trieu", "< 700k", "duoi 1.000.000d", "toi da 1tr", "khong qua 800k", "re hon 1tr"
  const maxMatch = normText.match(
    new RegExp(
      `(?:duoi|nho hon|it hon|toi da|khong qua|re hon|tam|khoang|ngan sach|budget|<|<=)\\s*${numPattern}\\s*(tr|trieu|m|k|nghin|ngan|d|dong|vnd)?`
    )
  );
  if (maxMatch) {
    const maxBudget = toVnd(maxMatch[1], maxMatch[2]);
    if (maxBudget !== null) return { minBudget: null, maxBudget };
  }

  // Trên X: "tren 1 trieu", "> 2tr", "tu 1 trieu tro len"
  const minMatch = normText.match(
    new RegExp(
      `(?:tren|hon|tu|toi thieu|>|>=)\\s*${numPattern}\\s*(tr|trieu|m|k|nghin|ngan|d|dong|vnd)?`
    )
  );
  if (minMatch) {
    const minBudget = toVnd(minMatch[1], minMatch[2]);
    if (minBudget !== null) return { minBudget, maxBudget: null };
  }

  return { minBudget: null, maxBudget: null };
}

// Trích xuất thực thể & ý định từ câu hỏi của người dùng
export function analyzeQuery(rawQuestion, events = []) {
  const norm = normalizeText(rawQuestion);

  // 1. Khu vực (hỗ trợ viết tắt SG -> TP.HCM, HN -> Hà Nội, ...)
  let regionMatch = null;
  for (const reg of REGION_ALIASES) {
    const matchedAlias = reg.aliases.find((a) => hasAlias(norm, a));
    if (matchedAlias) {
      regionMatch = {
        regionId: reg.regionId,
        regionName: reg.canonicalName,
        matchedAlias,
      };
      break;
    }
  }

  // 2. Khu vực chưa hỗ trợ
  let unsupportedLocation = null;
  if (!regionMatch) {
    for (const loc of UNSUPPORTED_LOCATIONS) {
      if (hasAlias(norm, loc.key)) {
        unsupportedLocation = loc.label;
        break;
      }
    }
  }

  // 3. Thể loại nhạc
  let categoryMatch = null;
  for (const cat of CATEGORY_ALIASES) {
    if (cat.keywords.some((kw) => hasAlias(norm, kw))) {
      categoryMatch = { categoryId: cat.categoryId, categoryName: cat.name };
      break;
    }
  }

  // 4. Hạng vé (VIP / SVIP / VVIP / GA / Tiêu chuẩn / Rẻ nhất / Đắt nhất)
  let tierFilter = null;
  if (/\b(vvip)\b/.test(norm)) tierFilter = 'VVIP';
  else if (/\b(svip)\b/.test(norm)) tierFilter = 'SVIP';
  else if (/\b(vip)\b/.test(norm)) tierFilter = 'VIP';
  else if (/\b(fanzone|ga|dung|standing)\b/.test(norm)) tierFilter = 'GA';
  else if (/\b(tieu chuan|pho thong|standard|cat)\b/.test(norm)) tierFilter = 'STD';

  const asksCheapest = /\b(re nhat|thap nhat|gia mem|tiet kiem)\b/.test(norm);
  const asksMostExpensive = /\b(dat nhat|cao nhat|xin nhat|cao cap nhat)\b/.test(norm);
  const asksPrice = /\b(gia|bao nhieu|tien|phi|vip|svip|vvip|hang ve|re nhat|dat nhat)\b/.test(norm);
  const asksSoldOut = /\b(het ve|sold out|chay ve)\b/.test(norm);
  const asksAvailableOnly = /\b(con ve|con cho|dang mo ban|con ghe)\b/.test(norm);
  const asksHot = /\b(hot|noi bat|ban chay|de xuat|goi y|hay nhat)\b/.test(norm);
  const asksAllEvents = /\b(tat ca|toan bo|danh sach|cac su kien|nhung su kien|co show nao|co concert nao)\b/.test(norm);

  // 5. Ngân sách
  const { minBudget, maxBudget } = parseBudget(norm);

  // 6. Nghệ sĩ có trong DB (hỗ trợ tên rút gọn như "Sơn Tùng" -> "Sơn Tùng M-TP", "Vũ" -> "Vũ.")
  const matchedArtists = [];
  const seenArtists = new Set();
  for (const evt of events) {
    for (const artist of evt.artists || []) {
      const na = normalizeText(artist).replace(/\./g, '').trim();
      const artistVariants = [na];
      if (na.includes('m-tp')) artistVariants.push(na.replace('m-tp', '').trim());
      if (na.startsWith('dj ')) artistVariants.push(na.slice(3).trim());
      if (na.includes('masterd')) artistVariants.push('quang hung');

      const matched = artistVariants.some((v) => v.length >= 2 && hasAlias(norm, v));
      if (matched && !seenArtists.has(artist)) {
        seenArtists.add(artist);
        matchedArtists.push(artist);
      }
    }
  }

  // 7. Tên sự kiện cụ thể trong DB
  const matchedEventIds = [];
  for (const evt of events) {
    const nt = normalizeText(evt.title);
    const shortTokens = nt
      .split(' ')
      .filter((w) => w.length >= 4 && !['concert', '2026', '2027', 'nhac', 'festival', 'super', 'tour'].includes(w));
    const hitCount = shortTokens.filter((tok) => norm.includes(tok)).length;
    if (hitCount >= 2 || (evt.id && norm.includes(evt.id.toLowerCase()))) {
      matchedEventIds.push(evt.id);
    }
  }

  // 8. Nghệ sĩ ngoài hệ thống (chống ảo giác)
  let externalArtist = null;
  if (matchedArtists.length === 0) {
    externalArtist = KNOWN_EXTERNAL_ARTISTS.find((a) => hasAlias(norm, a)) || null;
  }

  // 9. Policy / FAQ docs
  const matchedPolicies = POLICY_DOCS.filter((doc) => doc.keywords.some((kw) => norm.includes(kw)));

  // 10. Lời chào
  const isGreeting =
    /^(xin chao|chao|hello|hi|hey|alo|helo|chao ban|chao bot|ban la ai|ban lam duoc gi)\b/.test(norm) &&
    !regionMatch &&
    !categoryMatch &&
    !asksPrice &&
    matchedArtists.length === 0 &&
    matchedEventIds.length === 0 &&
    matchedPolicies.length === 0;

  // 11. Ngoài phạm vi (chặn ngay cả khi có nhắc tên thành phố như "thời tiết Sài Gòn" miễn không có ngữ cảnh âm nhạc/vé)
  const hasMusicDomainContext =
    /\b(ve|concert|show|su kien|nhac|ca si|nghe si|gia ve|dat ve|giu cho|qr|zone|vip|svip|vvip|san khau|hoa nhac|lineup)\b/.test(
      norm
    );
  const isOffTopic =
    OFF_TOPIC_PATTERNS.some((re) => re.test(norm)) &&
    !hasMusicDomainContext &&
    !categoryMatch &&
    matchedArtists.length === 0 &&
    matchedEventIds.length === 0 &&
    matchedPolicies.length === 0;

  return {
    norm,
    regionMatch,
    unsupportedLocation,
    categoryMatch,
    tierFilter,
    asksCheapest,
    asksMostExpensive,
    asksPrice,
    asksSoldOut,
    asksAvailableOnly,
    asksHot,
    asksAllEvents,
    minBudget,
    maxBudget,
    matchedArtists,
    matchedEventIds,
    externalArtist,
    matchedPolicies,
    isGreeting,
    isOffTopic,
  };
}

// Lọc zone theo hạng vé (VIP / SVIP / VVIP / GA / STD)
function filterZonesByTier(zones = [], tierFilter) {
  if (!tierFilter) return zones;
  return zones.filter((z) => {
    const label = normalizeText(`${z.code || ''} ${z.name || ''}`);
    if (tierFilter === 'VVIP') return label.includes('vvip');
    if (tierFilter === 'SVIP') return label.includes('svip');
    if (tierFilter === 'VIP') return label.includes('vip'); // Bao gồm VIP, SVIP, VVIP
    if (tierFilter === 'GA') return label.includes('ga') || label.includes('fanzone') || label.includes('dung') || label.includes('stand');
    if (tierFilter === 'STD') return label.includes('std') || label.includes('tieu chuan') || label.includes('pho thong') || label.includes('cat');
    return true;
  });
}

// Truy xuất sự kiện phù hợp từ dữ liệu live SQL Server (Bước Retrieval trong RAG)
function retrieveEvents(events, analysis) {
  let candidates = [...events];

  if (analysis.matchedEventIds.length > 0) {
    candidates = candidates.filter((e) => analysis.matchedEventIds.includes(e.id));
  } else {
    if (analysis.regionMatch) {
      candidates = candidates.filter((e) => e.regionId === analysis.regionMatch.regionId);
    }
    if (analysis.categoryMatch) {
      candidates = candidates.filter((e) => e.category === analysis.categoryMatch.categoryId);
    }
    if (analysis.matchedArtists.length > 0) {
      candidates = candidates.filter((e) =>
        (e.artists || []).some((a) => analysis.matchedArtists.includes(a))
      );
    }
    if (analysis.asksSoldOut) {
      candidates = candidates.filter((e) => e.status === 'SOLD_OUT');
    } else if (analysis.asksAvailableOnly) {
      candidates = candidates.filter((e) => e.status !== 'SOLD_OUT');
    }
    if (analysis.tierFilter) {
      candidates = candidates.filter((e) => filterZonesByTier(e.zones, analysis.tierFilter).length > 0);
    }
    if (analysis.maxBudget !== null) {
      candidates = candidates.filter((e) => {
        const zones = analysis.tierFilter ? filterZonesByTier(e.zones, analysis.tierFilter) : e.zones || [];
        return zones.some((z) => z.price <= analysis.maxBudget) || e.minPrice <= analysis.maxBudget;
      });
    }
    if (analysis.minBudget !== null) {
      candidates = candidates.filter((e) => {
        const zones = analysis.tierFilter ? filterZonesByTier(e.zones, analysis.tierFilter) : e.zones || [];
        return zones.some((z) => z.price >= analysis.minBudget) || e.maxPrice >= analysis.minBudget;
      });
    }
  }

  // Sắp xếp thông minh theo ý định câu hỏi
  if (analysis.asksCheapest) {
    candidates.sort((a, b) => (a.minPrice || 0) - (b.minPrice || 0));
  } else if (analysis.asksMostExpensive) {
    candidates.sort((a, b) => (b.maxPrice || 0) - (a.maxPrice || 0));
  } else {
    const scoreStatus = (s) => (s === 'HOT' ? 3 : s === 'ALMOST_FULL' ? 2 : s === 'AVAILABLE' ? 1 : 0);
    candidates.sort((a, b) => scoreStatus(b.status) - scoreStatus(a.status));
  }

  return candidates;
}

// Tạo danh sách thẻ gợi ý sự kiện trả về cho UI Chatbot [DKAL-15]
function mapSuggestedEvents(events, tierFilter) {
  return events.slice(0, 4).map((e) => {
    const matchedZones = tierFilter ? filterZonesByTier(e.zones, tierFilter) : e.zones || [];
    const highlightZone = matchedZones[0] || (e.zones || [])[0] || null;
    return {
      id: e.id,
      title: e.title,
      regionId: e.regionId,
      regionName: e.regionName,
      categoryName: e.categoryName,
      dateDisplay: e.dateDisplay,
      venue: e.venue,
      minPrice: e.minPrice,
      maxPrice: e.maxPrice,
      status: e.status,
      statusLabel: e.statusLabel,
      image: e.image,
      highlightZone: highlightZone
        ? {
            code: highlightZone.code,
            name: highlightZone.name,
            price: highlightZone.price,
            remaining: highlightZone.remaining,
          }
        : null,
    };
  });
}

// Bộ tổng hợp câu trả lời tiếng Việt 100% bám sát dữ liệu RAG (Zero Hallucination)
function synthesizeLocalRagAnswer(analysis, matchedEvents, allEvents) {
  const availableRegions = [...new Set(allEvents.map((e) => e.regionName))].join(', ');

  // 1. Guardrail: Ngoài phạm vi
  if (analysis.isOffTopic) {
    return {
      intent: 'GUARDRAIL_OUT_OF_SCOPE',
      guardrail: {
        grounded: true,
        triggered: true,
        reason: 'Câu hỏi ngoài phạm vi sự kiện âm nhạc & vé DKAL Ticket',
      },
      answer:
        '🛡️ Mình là **Trợ lý AI chuyên trách của DKAL Ticket**, chỉ hỗ trợ tra cứu sự kiện âm nhạc, giá vé theo khu vực (Zone Map), nghệ sĩ biểu diễn và quy định đặt vé QR.\n\n' +
        'Mình không thể trả lời các nội dung ngoài phạm vi trên để đảm bảo thông tin chính xác. Bạn có muốn mình gợi ý concert đang mở bán tại **TP.HCM, Hà Nội, Đà Lạt hoặc Đà Nẵng** không?',
      suggestedEvents: [],
      followUpPrompts: [
        'Giá vé VIP ở SG bao nhiêu?',
        'Concert dưới 1 triệu ở TP.HCM',
        'Quy định giữ chỗ 10 phút như thế nào?',
      ],
    };
  }

  // 2. Guardrail: Khu vực chưa có trong SQL Server
  if (analysis.unsupportedLocation) {
    return {
      intent: 'GUARDRAIL_NOT_FOUND',
      guardrail: {
        grounded: true,
        triggered: true,
        reason: `Không có sự kiện tại "${analysis.unsupportedLocation}" trong cơ sở dữ liệu`,
      },
      answer:
        `🛡️ Hiện tại hệ thống **DKAL Ticket** chưa có sự kiện âm nhạc nào được mở bán tại **${analysis.unsupportedLocation}**.\n\n` +
        `📍 Dữ liệu thực tế hiện có trên hệ thống gồm các khu vực: **${availableRegions}**.\n` +
        'Bạn muốn xem lịch diễn ở khu vực nào trong danh sách trên?',
      suggestedEvents: [],
      followUpPrompts: [
        'Xem các concert ở SG (TP.HCM)',
        'Có show nào ở Đà Nẵng không?',
        'Đêm nhạc Acoustic ở Đà Lạt',
      ],
    };
  }

  // 3. Guardrail: Nghệ sĩ không có trong lịch diễn DB
  if (analysis.externalArtist) {
    const artistTitle = analysis.externalArtist
      .split(' ')
      .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
      .join(' ');
    return {
      intent: 'GUARDRAIL_NOT_FOUND',
      guardrail: {
        grounded: true,
        triggered: true,
        reason: `Nghệ sĩ "${artistTitle}" không có lịch diễn trong SQL Server`,
      },
      answer:
        `🛡️ Hiện hệ thống **DKAL Ticket** chưa ghi nhận lịch biểu diễn hay thông tin mở bán vé nào của **${artistTitle}**.\n\n` +
        'Để tránh cung cấp thông tin sai lệch, mình chỉ gợi ý các nghệ sĩ đang có lịch diễn chính thức trên hệ thống như: **HIEUTHUHAI, Hà Anh Tuấn, Sơn Tùng M-TP, Mỹ Tâm, Vũ., Martin Garrix, Karik, Hoàng Dũng**.',
      suggestedEvents: [],
      followUpPrompts: [
        'Show nào có Hà Anh Tuấn?',
        'Concert nào có Sơn Tùng M-TP?',
        'Gợi ý đêm nhạc đang bán chạy nhất',
      ],
    };
  }

  // 4. Lời chào
  if (analysis.isGreeting) {
    const openCount = allEvents.filter((e) => e.status !== 'SOLD_OUT').length;
    return {
      intent: 'GREETING',
      guardrail: { grounded: true, triggered: false, reason: null },
      answer:
        `Xin chào! Mình là **DKAL AI Assistant** kết nối trực tiếp dữ liệu sự kiện SQL Server 🎵.\n` +
        `Hiện hệ thống có **${allEvents.length} sự kiện** (${openCount} sự kiện đang mở bán) tại **${availableRegions}**.\n\n` +
        'Bạn có thể hỏi mình theo:\n' +
        '• **Khu vực** (hỗ trợ viết tắt như `SG`, `HN`, `Đà Lạt`, `Đà Nẵng`)\n' +
        '• **Hạng vé & ngân sách** (VD: *"Giá vé VIP ở SG"*, *"Show dưới 700k"*)\n' +
        '• **Gu nhạc / Ca sĩ** (Indie, Acoustic, EDM, Rap, Hà Anh Tuấn, HIEUTHUHAI...)\n' +
        '• **Quy định giữ chỗ 10 phút, thanh toán VNPay/MoMo & vé QR**.',
      suggestedEvents: mapSuggestedEvents(allEvents.filter((e) => e.featured), null),
      followUpPrompts: [
        'Giá vé hạng VIP ở SG là bao nhiêu?',
        'Show Indie/Acoustic ở Đà Lạt hoặc Hà Nội',
        'Concert nào giá vé dưới 700k?',
      ],
    };
  }

  // 5. Chính sách / FAQ (nếu câu hỏi chỉ hỏi quy định và không hỏi cụ thể 1 sự kiện)
  if (
    analysis.matchedPolicies.length > 0 &&
    !analysis.regionMatch &&
    !analysis.categoryMatch &&
    analysis.matchedArtists.length === 0 &&
    analysis.matchedEventIds.length === 0 &&
    !analysis.tierFilter &&
    analysis.maxBudget === null
  ) {
    const combined = analysis.matchedPolicies.map((p) => p.answer).join('\n\n');
    return {
      intent: 'POLICY_FAQ',
      guardrail: { grounded: true, triggered: false, reason: null },
      answer: combined,
      suggestedEvents: [],
      followUpPrompts: [
        'Hướng dẫn đặt vé & chọn sơ đồ sân khấu',
        'Có concert nào đang mở bán ở SG?',
        'Vé điện tử QR check-in như thế nào?',
      ],
    };
  }

  // 6. Không tìm thấy sự kiện khớp tiêu chí cụ thể -> Báo rõ, không bịa đặt
  const hasSpecificFilter =
    Boolean(analysis.regionMatch) ||
    Boolean(analysis.categoryMatch) ||
    analysis.matchedArtists.length > 0 ||
    analysis.matchedEventIds.length > 0 ||
    Boolean(analysis.tierFilter) ||
    analysis.maxBudget !== null ||
    analysis.minBudget !== null ||
    analysis.asksSoldOut;

  if (hasSpecificFilter && matchedEvents.length === 0) {
    const conditions = [];
    if (analysis.regionMatch) conditions.push(`khu vực ${analysis.regionMatch.regionName}`);
    if (analysis.categoryMatch) conditions.push(`dòng nhạc ${analysis.categoryMatch.categoryName}`);
    if (analysis.tierFilter) conditions.push(`hạng vé ${analysis.tierFilter}`);
    if (analysis.maxBudget !== null) conditions.push(`ngân sách ≤ ${formatVND(analysis.maxBudget)}`);
    if (analysis.minBudget !== null) conditions.push(`ngân sách ≥ ${formatVND(analysis.minBudget)}`);
    if (analysis.matchedArtists.length > 0) conditions.push(`nghệ sĩ ${analysis.matchedArtists.join(', ')}`);

    return {
      intent: 'GUARDRAIL_NOT_FOUND',
      guardrail: {
        grounded: true,
        triggered: true,
        reason: 'Không có sự kiện khớp 100% điều kiện lọc trong SQL Server',
      },
      answer:
        `🔍 Mình đã tra cứu trên SQL Server nhưng hiện **không có sự kiện nào khớp hoàn toàn** với tiêu chí: **${conditions.join(' • ')}**.\n\n` +
        'Bạn có thể nới rộng ngân sách hoặc xem các sự kiện nổi bật khác đang mở bán bên dưới nhé!',
      suggestedEvents: mapSuggestedEvents(
        allEvents.filter((e) => e.status !== 'SOLD_OUT'),
        null
      ).slice(0, 3),
      followUpPrompts: [
        'Xem tất cả sự kiện đang mở bán',
        'Concert rẻ nhất hiện tại là show nào?',
        'Gợi ý đêm nhạc ở TP.HCM',
      ],
    };
  }

  // 7. Tổng hợp câu trả lời chi tiết từ sự kiện truy xuất được (VIP / Giá vé / Khu vực / Nghệ sĩ / Gợi ý chung)
  const targetEvents = matchedEvents.length > 0 ? matchedEvents : allEvents.filter((e) => e.status !== 'SOLD_OUT');
  const displayList = targetEvents.slice(0, 5);

  // Header tóm tắt tiêu chí đã hiểu (thể hiện rõ chuẩn hóa "SG" -> "TP. Hồ Chí Minh" cho DKAL-48!)
  const headerParts = [];
  if (analysis.regionMatch) {
    const aliasNote =
      normalizeText(analysis.regionMatch.matchedAlias) !== normalizeText(analysis.regionMatch.regionName)
        ? ` (chuẩn hóa từ "${analysis.regionMatch.matchedAlias.toUpperCase()}")`
        : '';
    headerParts.push(`khu vực **${analysis.regionMatch.regionName}**${aliasNote}`);
  }
  if (analysis.categoryMatch) headerParts.push(`dòng nhạc **${analysis.categoryMatch.categoryName}**`);
  if (analysis.matchedArtists.length > 0) headerParts.push(`nghệ sĩ **${analysis.matchedArtists.join(', ')}**`);
  if (analysis.tierFilter) headerParts.push(`hạng vé **${analysis.tierFilter}**`);
  if (analysis.maxBudget !== null) headerParts.push(`giá ≤ **${formatVND(analysis.maxBudget)}**`);
  if (analysis.minBudget !== null) headerParts.push(`giá ≥ **${formatVND(analysis.minBudget)}**`);
  if (analysis.asksCheapest) headerParts.push('sắp xếp **giá rẻ nhất trước**');
  if (analysis.asksMostExpensive) headerParts.push('sắp xếp **hạng cao cấp nhất trước**');

  let intro = '';
  if (headerParts.length > 0) {
    intro = `📍 Dựa trên dữ liệu trực tiếp từ SQL Server cho ${headerParts.join(', ')}, mình tìm thấy **${targetEvents.length} sự kiện** phù hợp:\n`;
  } else {
    intro = `🎵 Hiện hệ thống DKAL Ticket đang mở bán **${targetEvents.length} sự kiện âm nhạc nổi bật**:\n`;
  }

  const lines = displayList.map((evt, idx) => {
    const zonesToShow = analysis.tierFilter ? filterZonesByTier(evt.zones, analysis.tierFilter) : evt.zones || [];
    const budgetZones =
      analysis.maxBudget !== null ? zonesToShow.filter((z) => z.price <= analysis.maxBudget) : zonesToShow;
    const finalZones = budgetZones.length > 0 ? budgetZones : zonesToShow;

    let priceLine = '';
    if (analysis.tierFilter || analysis.asksPrice || analysis.matchedEventIds.length > 0) {
      const zoneDesc = finalZones
        .map((z) => `${z.name}: **${formatVND(z.price)}** (${z.remaining > 0 ? `còn ${z.remaining} vé` : 'Hết vé'})`)
        .join(' | ');
      priceLine = `   • Hạng vé: ${zoneDesc}`;
    } else {
      priceLine = `   • Giá vé: **${formatVND(evt.minPrice)} – ${formatVND(evt.maxPrice)}** • Trạng thái: ${evt.statusLabel}`;
    }

    return (
      `\n**${idx + 1}. ${evt.title}**\n` +
      `   • Thời gian & Địa điểm: ${evt.dateDisplay} — ${evt.venue}\n` +
      `${priceLine}`
    );
  });

  // Nếu câu hỏi vừa hỏi sự kiện vừa nhắc tới chính sách -> đính kèm thêm
  let policyNote = '';
  if (analysis.matchedPolicies.length > 0) {
    policyNote = `\n\n${analysis.matchedPolicies[0].answer}`;
  }

  const intent = analysis.tierFilter || analysis.asksPrice
    ? 'PRICE_VIP'
    : analysis.matchedArtists.length > 0
      ? 'ARTIST_SEARCH'
      : 'EVENT_SEARCH';

  const followUps = [];
  if (analysis.regionMatch?.regionId === 'HCM') {
    followUps.push('So sánh giá vé VIP ở SG', 'Show nào ở TP.HCM giá dưới 800k?', 'Quy định giữ chỗ 10 phút');
  } else if (analysis.regionMatch?.regionId === 'HN') {
    followUps.push('Show ở Hà Nội nào còn vé?', 'Đêm nhạc Acoustic ở Đà Lạt', 'Cách tải vé QR PNG');
  } else {
    followUps.push('Giá vé VIP ở SG bao nhiêu?', 'Show Indie/Acoustic ở Đà Lạt', 'Thanh toán VNPay & MoMo thế nào?');
  }

  return {
    intent,
    guardrail: { grounded: true, triggered: false, reason: null },
    answer: `${intro}${lines.join('\n')}${policyNote}\n\n👉 Bạn có thể bấm trực tiếp vào thẻ sự kiện bên dưới để mở **Sơ đồ sân khấu (Zone Map)** và giữ chỗ 10 phút.`,
    suggestedEvents: mapSuggestedEvents(displayList, analysis.tierFilter),
    followUpPrompts: followUps,
  };
}

// Gọi Gemini LLM thật (tùy chọn khi cấu hình process.env.GEMINI_API_KEY) với System Prompt chống ảo giác chặt chẽ
async function callGeminiWithRagContext(question, retrievedEvents, matchedPolicies, history = []) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return null;

  const model = process.env.GEMINI_MODEL || 'gemini-2.0-flash';
  const contextPayload = {
    events: retrievedEvents.slice(0, 6).map((e) => ({
      id: e.id,
      title: e.title,
      regionId: e.regionId,
      regionName: e.regionName,
      categoryName: e.categoryName,
      venue: e.venue,
      dateDisplay: e.dateDisplay,
      statusLabel: e.statusLabel,
      artists: e.artists,
      zones: (e.zones || []).map((z) => ({
        code: z.code,
        name: z.name,
        priceVND: z.price,
        remaining: z.remaining,
      })),
    })),
    policies: matchedPolicies.map((p) => ({ id: p.id, title: p.title, content: p.answer })),
  };

  const systemInstruction =
    'Bạn là Trợ lý AI của hệ thống bán vé sự kiện âm nhạc DKAL Ticket. ' +
    'QUY TẮC CHỐNG ẢO GIÁC (GUARDRAILS BẮT BUỘC): ' +
    '1. CHỈ sử dụng dữ liệu sự kiện, giá vé, số ghế còn lại, nghệ sĩ và chính sách nằm trong JSON NGỮ CẢNH bên dưới. ' +
    '2. TUYỆT ĐỐI KHÔNG tự bịa tên sự kiện, ngày diễn, giá vé hay nghệ sĩ không có trong ngữ cảnh. ' +
    '3. Lưu ý các từ viết tắt khu vực: SG / Sài Gòn = TP. Hồ Chí Minh, HN = Hà Nội, ĐN = Đà Nẵng, ĐL = Đà Lạt. ' +
    '4. Trả lời bằng tiếng Việt ngắn gọn, rõ ràng, thân thiện, có định dạng giá tiền VNĐ chính xác.\n\n' +
    `NGỮ CẢNH SQL SERVER & CHÍNH SÁCH:\n${JSON.stringify(contextPayload)}`;

  const recentHistory = Array.isArray(history)
    ? history.slice(-4).map((m) => ({
        role: m.sender === 'user' ? 'user' : 'model',
        parts: [{ text: String(m.text || '').slice(0, 500) }],
      }))
    : [];

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 4500);
  try {
    const resp = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: systemInstruction }] },
          contents: [...recentHistory, { role: 'user', parts: [{ text: question }] }],
          generationConfig: { temperature: 0.2, maxOutputTokens: 600 },
        }),
      }
    );
    if (!resp.ok) return null;
    const data = await resp.json();
    const text = data?.candidates?.[0]?.content?.parts?.map((p) => p.text).join('\n').trim();
    return text ? { text, model } : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

// Hàm entrypoint chính của Service Chatbot AI RAG/LLM [DKAL-24]
export async function answerChatbotQuestion({ message, events = [], history = [] }) {
  const startedAt = Date.now();
  const question = String(message || '').trim();
  if (!question) {
    return {
      answer: 'Bạn hãy nhập câu hỏi về sự kiện, khu vực, giá vé hoặc quy định đặt vé nhé!',
      mode: 'RAG_LOCAL',
      model: 'dkal-rag-engine-v1',
      intent: 'EMPTY',
      normalizedQuery: {},
      guardrail: { grounded: true, triggered: false, reason: null },
      sources: [],
      suggestedEvents: [],
      followUpPrompts: ['Giá vé VIP ở SG bao nhiêu?', 'Show Indie ở Đà Lạt', 'Quy định giữ chỗ 10 phút'],
      latencyMs: Date.now() - startedAt,
    };
  }

  const analysis = analyzeQuery(question, events);
  const retrievedEvents = retrieveEvents(events, analysis);
  const localResult = synthesizeLocalRagAnswer(analysis, retrievedEvents, events);

  // Chỉ gọi LLM tổng hợp tự nhiên khi câu hỏi KHÔNG bị chặn bởi Guardrail và có GEMINI_API_KEY
  let mode = 'RAG_LOCAL';
  let model = 'dkal-rag-engine-v1';
  let finalAnswer = localResult.answer;

  if (!localResult.guardrail.triggered && !analysis.isGreeting && process.env.GEMINI_API_KEY) {
    const llmReply = await callGeminiWithRagContext(
      question,
      retrievedEvents.length > 0 ? retrievedEvents : events,
      analysis.matchedPolicies,
      history
    );
    if (llmReply?.text) {
      finalAnswer = llmReply.text;
      mode = 'RAG_LLM';
      model = llmReply.model;
    }
  }

  const sources = [
    ...localResult.suggestedEvents.map((e) => ({
      type: 'SQL_EVENT',
      id: e.id,
      title: e.title,
    })),
    ...analysis.matchedPolicies.map((p) => ({
      type: 'POLICY_DOC',
      id: p.id,
      title: p.title,
    })),
  ];

  return {
    answer: finalAnswer,
    mode,
    model,
    intent: localResult.intent,
    normalizedQuery: {
      regionId: analysis.regionMatch?.regionId || null,
      regionName: analysis.regionMatch?.regionName || null,
      matchedAlias: analysis.regionMatch?.matchedAlias || null,
      categoryId: analysis.categoryMatch?.categoryId || null,
      categoryName: analysis.categoryMatch?.categoryName || null,
      tierFilter: analysis.tierFilter,
      minBudget: analysis.minBudget,
      maxBudget: analysis.maxBudget,
      matchedArtists: analysis.matchedArtists,
    },
    guardrail: localResult.guardrail,
    sources,
    suggestedEvents: localResult.suggestedEvents,
    followUpPrompts: localResult.followUpPrompts,
    latencyMs: Date.now() - startedAt,
  };
}

export const CHATBOT_QUICK_SUGGESTIONS = [
  {
    label: 'Giá vé VIP ở SG',
    question: 'Giá vé hạng VIP các concert ở SG là bao nhiêu?',
  },
  {
    label: 'Concert dưới 1tr ở TP.HCM',
    question: 'Ở SG (TP.HCM) có concert nào giá dưới 1 triệu?',
  },
  {
    label: 'Indie/Acoustic Đà Lạt',
    question: 'Gợi ý đêm nhạc Indie/Acoustic nhẹ nhàng ở Đà Lạt',
  },
  {
    label: 'Show Hà Nội còn vé',
    question: 'Ở HN có sự kiện nào đang mở bán còn vé không?',
  },
  {
    label: 'Giữ chỗ 10p & vé QR',
    question: 'Quy định giữ chỗ 10 phút và nhận vé điện tử QR như thế nào?',
  },
];
