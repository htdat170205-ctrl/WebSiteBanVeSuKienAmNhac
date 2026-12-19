/**
 * Chuẩn hóa chuỗi tiếng Việt để tìm kiếm không phân biệt hoa/thường và dấu.
 */
export function normalizeText(value) {
  return String(value || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .trim();
}

/**
 * Làm giàu dữ liệu zone cho chi tiết sự kiện (DKAL-12).
 */
export function enrichEventDetails(event) {
  const zones = (event.zones || []).map((z) => ({
    ...z,
    soldCount: Math.max(0, (z.capacity || 0) - (z.remaining || 0)),
    isSoldOut: (z.remaining || 0) <= 0,
  }));
  const prices = zones.length ? zones.map((z) => z.price) : [0];
  const totalCapacity = zones.reduce((sum, z) => sum + (z.capacity || 0), 0);
  const totalRemaining = zones.reduce((sum, z) => sum + (z.remaining || 0), 0);

  return {
    ...event,
    zones,
    minPrice: Math.min(...prices),
    maxPrice: Math.max(...prices),
    totalCapacity,
    totalRemaining,
  };
}

/**
 * Lọc và sắp xếp danh sách sự kiện theo nhiều tiêu chí (DKAL-10, DKAL-11, DKAL-21).
 */
export function filterAndSortEvents(events, query = {}) {
  const region = (query.region || query.regionId || '').trim().toUpperCase();
  const category = (query.category || query.categoryId || '').trim().toUpperCase();
  const keyword = normalizeText(query.q || query.search || query.keyword);
  const artistQuery = normalizeText(query.artist);
  const statusParam = (query.status || '').trim().toUpperCase();
  const statuses = statusParam && statusParam !== 'ALL' ? statusParam.split(',').map((s) => s.trim()) : [];

  const minPrice = query.minPrice !== undefined && query.minPrice !== '' ? Number(query.minPrice) : null;
  const maxPrice = query.maxPrice !== undefined && query.maxPrice !== '' ? Number(query.maxPrice) : null;
  const dateFrom = query.dateFrom ? new Date(query.dateFrom) : null;
  const dateTo = query.dateTo ? new Date(query.dateTo) : null;
  if (dateTo && /^\d{4}-\d{2}-\d{2}$/.test(String(query.dateTo).trim())) {
    dateTo.setHours(23, 59, 59, 999);
  }

  let featuredFilter = null;
  if (query.featured === 'true' || query.featured === '1') featuredFilter = true;
  if (query.featured === 'false' || query.featured === '0') featuredFilter = false;

  const filtered = events.filter((ev) => {
    if (region && region !== 'ALL' && String(ev.regionId || '').toUpperCase() !== region) {
      return false;
    }
    if (category && category !== 'ALL' && String(ev.category || '').toUpperCase() !== category) {
      return false;
    }
    if (statuses.length && !statuses.includes(String(ev.status || '').toUpperCase())) {
      return false;
    }
    if (featuredFilter !== null && Boolean(ev.featured) !== featuredFilter) {
      return false;
    }
    if (keyword) {
      const haystack = [
        ev.id,
        ev.title,
        ev.description,
        ev.venue,
        ev.regionName,
        ev.categoryName,
        ...(ev.artists || []),
      ]
        .map(normalizeText)
        .join(' ');
      if (!haystack.includes(keyword)) {
        return false;
      }
    }
    if (artistQuery) {
      const hasArtist = (ev.artists || []).some((a) => normalizeText(a).includes(artistQuery));
      if (!hasArtist) return false;
    }
    if (minPrice !== null && !Number.isNaN(minPrice)) {
      const zones = ev.zones || [];
      const matchesMin = zones.length
        ? zones.some((z) => z.price >= minPrice && (maxPrice === null || Number.isNaN(maxPrice) || z.price <= maxPrice))
        : (ev.minPrice || 0) >= minPrice;
      if (!matchesMin) return false;
    } else if (maxPrice !== null && !Number.isNaN(maxPrice)) {
      const zones = ev.zones || [];
      const matchesMax = zones.length
        ? zones.some((z) => z.price <= maxPrice)
        : (ev.minPrice || 0) <= maxPrice;
      if (!matchesMax) return false;
    }
    if (dateFrom && !Number.isNaN(dateFrom.getTime())) {
      if (new Date(ev.date) < dateFrom) return false;
    }
    if (dateTo && !Number.isNaN(dateTo.getTime())) {
      if (new Date(ev.date) > dateTo) return false;
    }
    return true;
  });

  const sort = (query.sort || 'date_asc').trim();
  const sorted = [...filtered].sort((a, b) => {
    switch (sort) {
      case 'date_desc':
        return new Date(b.date) - new Date(a.date);
      case 'price_asc':
        return (a.minPrice || 0) - (b.minPrice || 0);
      case 'price_desc':
        return (b.minPrice || 0) - (a.minPrice || 0);
      case 'featured':
        if (Boolean(b.featured) !== Boolean(a.featured)) return b.featured ? 1 : -1;
        return new Date(a.date) - new Date(b.date);
      case 'date_asc':
      default:
        return new Date(a.date) - new Date(b.date);
    }
  });

  return sorted;
}

/**
 * Phân trang kết quả nếu client truyền page hoặc limit.
 */
export function paginateEvents(events, query = {}) {
  const total = events.length;
  const hasPagination = query.page !== undefined || query.limit !== undefined;
  if (!hasPagination) {
    return { items: events, total, page: 1, limit: total || 10, totalPages: 1 };
  }

  const page = Math.max(1, parseInt(query.page, 10) || 1);
  const limit = Math.min(100, Math.max(1, parseInt(query.limit, 10) || 10));
  const start = (page - 1) * limit;
  const items = events.slice(start, start + limit);
  const totalPages = Math.max(1, Math.ceil(total / limit));

  return { items, total, page, limit, totalPages };
}
