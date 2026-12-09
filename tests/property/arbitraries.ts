import fc from 'fast-check';

import { PRICE_TIERS, SHOP_TAGS, SHOP_TYPES, ZONE_IDS, type Shop, type ShopHours, type TimeRange, type Weekday } from '../../src/domain/types';

// property test 共用的產生器

export const hhmm = (minutes: number) =>
  `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;

export const timeRange: fc.Arbitrary<TimeRange> = fc.oneof(
  { weight: 1, arbitrary: fc.constant({ open: '00:00', close: '24:00' }) },
  {
    weight: 9,
    arbitrary: fc
      .record({ open: fc.integer({ min: 0, max: 1439 }), close: fc.integer({ min: 0, max: 1440 }) })
      .map(({ open, close }) => ({ open: hhmm(open), close: hhmm(close) })),
  },
);

export const weekday = fc.integer({ min: 0, max: 6 }) as fc.Arbitrary<Weekday>;

/** 2026–2030 的任意時刻（含閏年 2028） */
export const instant = fc
  .integer({ min: Date.UTC(2026, 0, 1), max: Date.UTC(2030, 11, 31) })
  .map((ms) => new Date(ms - (ms % 60_000))); // 對齊到整分，營業時間以分鐘計

const weekly = fc.dictionary(
  fc.constantFrom('0', '1', '2', '3', '4', '5', '6'),
  fc.array(timeRange, { minLength: 0, maxLength: 3 }),
).map((rec) => {
  const out: Partial<Record<Weekday, TimeRange[]>> = {};
  for (const [k, v] of Object.entries(rec)) out[Number(k) as Weekday] = v;
  return out;
});

const ymd = fc.integer({ min: Date.UTC(2026, 0, 1), max: Date.UTC(2030, 11, 31) }).map((ms) => new Date(ms).toISOString().slice(0, 10));

export const shopHours: fc.Arbitrary<ShopHours> = fc.record(
  {
    status: fc.constantFrom('verified', 'estimated', 'unknown'),
    weekly,
    monthlyClosures: fc.array(
      fc.record({ weekday, nth: fc.uniqueArray(fc.constantFrom(1, 2, 3, 4, 5, -1) as fc.Arbitrary<1 | 2 | 3 | 4 | 5 | -1>, { minLength: 1 }) }),
      { maxLength: 2 },
    ),
    exceptions: fc.array(
      fc.record({ date: ymd, closed: fc.option(fc.boolean(), { nil: undefined }), ranges: fc.option(fc.array(timeRange, { maxLength: 2 }), { nil: undefined }) }),
      { maxLength: 3 },
    ),
  },
  { requiredKeys: ['status', 'weekly'] },
);

const latLng = fc.record({
  lat: fc.double({ min: 25.03, max: 25.06, noNaN: true }),
  lng: fc.double({ min: 121.5, max: 121.55, noNaN: true }),
});

export const shop: fc.Arbitrary<Shop> = fc
  .record({
    id: fc.stringMatching(/^[a-z0-9]{1,6}$/),
    name: fc.constantFrom('星巴克', '麥當勞', '阿婆麵', 'Subway', 'cafe A', '鍋貼'),
    branch: fc.option(fc.constantFrom('華山店', '忠孝店'), { nil: undefined }),
    types: fc.uniqueArray(fc.constantFrom(...SHOP_TYPES), { minLength: 1, maxLength: 3 }),
    price: fc.constantFrom(...PRICE_TIERS),
    averageSpend: fc.option(fc.integer({ min: 0, max: 1200 }), { nil: undefined }),
    zone: fc.constantFrom(...ZONE_IDS),
    address: fc.constant('台北市中正區'),
    location: latLng,
    description: fc.constantFrom('好吃', '便宜大碗', '適合讀書'),
    tags: fc.uniqueArray(fc.constantFrom(...SHOP_TAGS), { maxLength: 4 }),
    hours: fc.constant({ status: 'unknown', weekly: {} } as ShopHours),
    status: fc.constantFrom('active', 'temporarily-closed', 'closed'),
    walkMinutes: fc.option(fc.integer({ min: 1, max: 30 }), { nil: undefined }),
  })
  .map((s) => s as Shop);

/** id 不重複的店家清單 */
export const shops = fc.uniqueArray(shop, { selector: (s) => s.id, maxLength: 25 });
