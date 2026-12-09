import fc from 'fast-check';
import { describe, expect, it } from 'vitest';

import { DEFAULT_FILTERS, hasActiveFilters, parseFilters, serializeFilters, toShopQuery } from '../../src/domain/urlState';
import { PRICE_TIERS, SHOP_TAGS, SHOP_TYPES, SORT_KEYS, ZONE_IDS, type Filters } from '../../src/domain/types';

// 網址狀態（開發文件 §6.5）：任何網址都不會讓頁面壞掉，正規化後的網址是穩定的

const KEYS = ['price', 'zone', 'types', 'tags', 'q', 'open', 'pick', 'sort'] as const;
const VALUES = [...PRICE_TIERS, ...ZONE_IDS, ...SHOP_TYPES, ...SHOP_TAGS, ...SORT_KEYS, '1', '0', 'x', ''];

/** 任意網址參數：合法值、重複值、亂序、垃圾字串混在一起 */
const rawParams = fc
  .array(
    fc.tuple(
      fc.oneof(fc.constantFrom(...KEYS), fc.string({ maxLength: 5 })),
      fc.oneof(
        fc.array(fc.constantFrom(...VALUES), { maxLength: 6 }).map((v) => v.join(',')),
        fc.string({ maxLength: 80, unit: 'grapheme' }),
      ),
    ),
    { maxLength: 10 },
  )
  .map((pairs) => new URLSearchParams(pairs));

const filters: fc.Arbitrary<Filters> = fc.record({
  price: fc.array(fc.constantFrom(...PRICE_TIERS)),
  zone: fc.array(fc.constantFrom(...ZONE_IDS)),
  types: fc.array(fc.constantFrom(...SHOP_TYPES)),
  tags: fc.array(fc.constantFrom(...SHOP_TAGS)),
  q: fc.string({ maxLength: 60, unit: 'grapheme' }),
  open: fc.boolean(),
  pick: fc.boolean(),
  sort: fc.constantFrom(...SORT_KEYS),
});

const ordered = <T>(list: T[], allowed: readonly T[]) => allowed.filter((v) => list.includes(v));

describe('parseFilters', () => {
  it('任何網址都不會丟例外，且只產生合法、去重、依固定順序的值', () => {
    fc.assert(
      fc.property(rawParams, (params) => {
        const f = parseFilters(params);
        expect(f.price).toEqual(ordered(f.price, PRICE_TIERS));
        expect(f.zone).toEqual(ordered(f.zone, ZONE_IDS));
        expect(f.types).toEqual(ordered(f.types, SHOP_TYPES));
        expect(f.tags).toEqual(ordered(f.tags, SHOP_TAGS));
        expect(SORT_KEYS).toContain(f.sort);
        expect([...f.q].length).toBeLessThanOrEqual(50);
      }),
      { numRuns: 1000 },
    );
  });

  it('關鍵字最多 50 個字，截斷時不會切壞 emoji 之類的雙字元文字', () => {
    fc.assert(
      fc.property(fc.string({ minLength: 40, maxLength: 80, unit: 'grapheme' }), (q) => {
        const parsed = parseFilters(new URLSearchParams({ q })).q;
        expect(q.startsWith(parsed)).toBe(true);
        expect(encodeURIComponent(parsed)).toBeTypeOf('string'); // 有半個 emoji（孤立代理字元）時會丟 URIError
      }),
      { numRuns: 1000 },
    );
  });
});

describe('serializeFilters', () => {
  it('正規化是冪等的：網址經過一次 parse→serialize 後就固定不變', () => {
    fc.assert(
      fc.property(rawParams, (params) => {
        const once = serializeFilters(parseFilters(params)).toString();
        const twice = serializeFilters(parseFilters(new URLSearchParams(once))).toString();
        expect(twice).toBe(once);
      }),
      { numRuns: 1000 },
    );
  });

  it('parse(serialize(f)) 還原出 f 的正規形式', () => {
    fc.assert(
      fc.property(filters, (f) => {
        const back = parseFilters(serializeFilters(f));
        expect(back).toEqual({
          price: ordered(f.price, PRICE_TIERS),
          zone: ordered(f.zone, ZONE_IDS),
          types: ordered(f.types, SHOP_TYPES),
          tags: ordered(f.tags, SHOP_TAGS),
          q: parseFilters(new URLSearchParams({ q: f.q.trim() })).q,
          open: f.open,
          pick: f.pick,
          sort: f.sort,
        });
      }),
      { numRuns: 1000 },
    );
  });

  it('預設值不寫進網址；只差排序時 hasActiveFilters 為 false', () => {
    expect(serializeFilters(DEFAULT_FILTERS).toString()).toBe('');
    fc.assert(
      fc.property(fc.constantFrom(...SORT_KEYS), (sort) => {
        expect(hasActiveFilters({ ...DEFAULT_FILTERS, sort })).toBe(false);
      }),
    );
  });
});

describe('toShopQuery', () => {
  const near = fc.record({ lat: fc.double({ min: 25, max: 25.1, noNaN: true }), lng: fc.double({ min: 121.4, max: 121.6, noNaN: true }) });

  it('同一組條件、陣列順序或重複不同，查詢條件（queryKey）相同', () => {
    fc.assert(
      fc.property(filters, (f) => {
        const shuffled: Filters = { ...f, price: [...f.price].reverse(), tags: [...f.tags, ...f.tags].reverse() };
        expect(toShopQuery(shuffled)).toEqual(toShopQuery(f));
      }),
    );
  });

  it('定位只在依距離排序時帶入，且位在同一個約 10 公尺格子內的位置產生同一個查詢', () => {
    fc.assert(
      fc.property(filters, near, (f, p) => {
        const q = toShopQuery(f, p);
        if (f.sort !== 'distance') {
          expect(q.near).toBeUndefined();
          return;
        }
        const snapped = { lat: Math.round(p.lat * 1e4) / 1e4, lng: Math.round(p.lng * 1e4) / 1e4 };
        expect(q.near).toEqual(snapped);
        expect(toShopQuery(f, snapped)).toEqual(q);
      }),
    );
  });
});
