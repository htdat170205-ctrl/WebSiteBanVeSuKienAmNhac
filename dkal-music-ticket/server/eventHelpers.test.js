import test from 'node:test';
import assert from 'node:assert/strict';
import {
  enrichEventDetails,
  filterAndSortEvents,
  normalizeText,
  paginateEvents,
} from './eventHelpers.js';
import { swaggerSpec } from './swagger.js';

const sampleEvents = [
  enrichEventDetails({
    id: 'EVT-01',
    title: 'ANH TRAI SAY HI CONCERT 2026',
    description: 'Đại nhạc hội tại Thủ Đức',
    regionId: 'HCM',
    regionName: 'TP. Hồ Chí Minh',
    venue: 'Vạn Phúc City, TP.HCM',
    date: '2026-12-19T19:00:00',
    category: 'LIVE_CONCERT',
    categoryName: 'Live Concert',
    status: 'HOT',
    featured: true,
    artists: ['HIEUTHUHAI', 'Isaac'],
    zones: [
      { zoneId: 1, code: 'VIP-A', name: 'SVIP', price: 4500000, capacity: 100, remaining: 12 },
      { zoneId: 2, code: 'CAT-2', name: 'Standard', price: 800000, capacity: 500, remaining: 140 },
    ],
  }),
  enrichEventDetails({
    id: 'EVT-02',
    title: 'NHỮNG THÀNH PHỐ MƠ MÀNG - HÀ NỘI',
    description: 'Lễ hội Indie & Acoustic mùa đông',
    regionId: 'HN',
    regionName: 'Hà Nội',
    venue: 'Công viên Yên Sở, Hà Nội',
    date: '2026-12-24T16:30:00',
    category: 'ACOUSTIC',
    categoryName: 'Indie & Acoustic',
    status: 'AVAILABLE',
    featured: true,
    artists: ['Vũ.', 'Ngọt'],
    zones: [
      { zoneId: 3, code: 'GA', name: 'General Admission', price: 650000, capacity: 400, remaining: 0 },
    ],
  }),
  enrichEventDetails({
    id: 'EVT-06',
    title: 'ĐÀ NẴNG BEACH COUNTDOWN 2027',
    description: 'Đêm nhạc EDM bên bờ biển',
    regionId: 'DN',
    regionName: 'Đà Nẵng',
    venue: 'Công viên Biển Đông, Đà Nẵng',
    date: '2026-12-31T20:00:00',
    category: 'EDM',
    categoryName: 'EDM & Festival',
    status: 'AVAILABLE',
    featured: false,
    artists: ['Sơn Tùng M-TP', 'Tóc Tiên'],
    zones: [
      { zoneId: 4, code: 'GA-COUPLE', name: 'Pháo Hoa', price: 450000, capacity: 800, remaining: 420 },
    ],
  }),
];

test('normalizeText removes Vietnamese diacritics and normalizes case', () => {
  assert.equal(normalizeText('  Đà Nẵng - Sơn Tùng M-TP  '), 'da nang - son tung m-tp');
});

test('enrichEventDetails computes prices, capacity, remaining, and sold-out flags', () => {
  const evt1 = sampleEvents[0];
  assert.equal(evt1.minPrice, 800000);
  assert.equal(evt1.maxPrice, 4500000);
  assert.equal(evt1.totalCapacity, 600);
  assert.equal(evt1.totalRemaining, 152);
  assert.equal(evt1.zones[0].soldCount, 88);
  assert.equal(evt1.zones[0].isSoldOut, false);

  const evt2 = sampleEvents[1];
  assert.equal(evt2.zones[0].isSoldOut, true);
});

test('filterAndSortEvents filters by region, category, keyword without diacritics, artist, and price range', () => {
  const byRegion = filterAndSortEvents(sampleEvents, { region: 'HCM' });
  assert.deepEqual(byRegion.map((e) => e.id), ['EVT-01']);

  const byKeyword = filterAndSortEvents(sampleEvents, { q: 'son tung' });
  assert.deepEqual(byKeyword.map((e) => e.id), ['EVT-06']);

  const byPrice = filterAndSortEvents(sampleEvents, { minPrice: '600000', maxPrice: '1000000', sort: 'price_asc' });
  assert.deepEqual(byPrice.map((e) => e.id), ['EVT-02', 'EVT-01']);

  const byDate = filterAndSortEvents(sampleEvents, { dateFrom: '2026-12-20', dateTo: '2026-12-25' });
  assert.deepEqual(byDate.map((e) => e.id), ['EVT-02']);
});

test('paginateEvents slices results and computes totalPages', () => {
  const paged = paginateEvents(sampleEvents, { page: '2', limit: '2' });
  assert.equal(paged.total, 3);
  assert.equal(paged.totalPages, 2);
  assert.deepEqual(paged.items.map((e) => e.id), ['EVT-06']);
});

test('swaggerSpec defines OpenAPI 3.0.3 paths for events, regions, and event details', () => {
  assert.equal(swaggerSpec.openapi, '3.0.3');
  assert.ok(swaggerSpec.paths['/api/events']);
  assert.ok(swaggerSpec.paths['/api/events/search']);
  assert.ok(swaggerSpec.paths['/api/events/{id}']);
  assert.ok(swaggerSpec.paths['/api/regions']);
  assert.ok(swaggerSpec.paths['/api/regions/{id}']);
  assert.ok(swaggerSpec.paths['/api/regions/{id}/events']);
});
