import fc from 'fast-check';
import { describe, expect, it } from 'vitest';

import { filterShops, sortShops } from '../../src/domain/filters';
import { distanceMeters } from '../../src/domain/geo';
import { priceInfo } from '../../src/domain/labels';
import { PRICE_TIERS, SHOP_TAGS, SHOP_TYPES, SORT_KEYS, ZONE_IDS, type ShopQuery } from '../../src/domain/types';
import { shops } from './arbitraries';

// 篩選語意（開發文件 §8.2）：同一參數內 OR、不同參數間 AND、tags 採 AND

const query: fc.Arbitrary<ShopQuery> = fc.record(
  {
    price: fc.uniqueArray(fc.constantFrom(...PRICE_TIERS)),
    zone: fc.uniqueArray(fc.constantFrom(...ZONE_IDS)),
    types: fc.uniqueArray(fc.constantFrom(...SHOP_TYPES)),
    tags: fc.uniqueArray(fc.constantFrom(...SHOP_TAGS), { maxLength: 2 }),
    q: fc.constantFrom('', ' ', '星巴克', '華山', '咖啡 華山', 'SUBWAY', '  阿婆  '),
  },
  { requiredKeys: [] },
);

const ids = (list: { id: string }[]) => list.map((s) => s.id);

describe('filterShops', () => {
  it('結果是輸入的子序列（不新增、不改順序），且永遠排除已歇業', () => {
    fc.assert(
      fc.property(shops, query, (list, q) => {
        const out = filterShops(list, q);
        expect(ids(out)).toEqual(ids(list.filter((s) => out.includes(s))));
        expect(out.every((s) => s.status !== 'closed')).toBe(true);
      }),
    );
  });

  it('每間店都滿足各條件（OR 內、AND 間），被排除的店至少違反一個條件', () => {
    fc.assert(
      fc.property(shops, query, (list, q) => {
        const out = new Set(filterShops(list, q));
        for (const s of list) {
          const ok =
            s.status !== 'closed' &&
            (!q.price?.length || q.price.includes(s.price)) &&
            (!q.zone?.length || q.zone.includes(s.zone)) &&
            (!q.types?.length || s.types.some((t) => q.types!.includes(t))) &&
            (!q.tags?.length || q.tags.every((t) => s.tags.includes(t)));
          if (!ok) expect(out.has(s)).toBe(false);
          if (ok && !q.q?.trim()) expect(out.has(s)).toBe(true);
        }
      }),
    );
  });

  it('單調性：多勾一個標籤或多加一個關鍵字結果只會變少；多勾一個價位只會變多', () => {
    fc.assert(
      fc.property(shops, query, fc.constantFrom(...SHOP_TAGS), fc.constantFrom(...PRICE_TIERS), (list, q, tag, price) => {
        const base = new Set(filterShops(list, q));
        for (const s of filterShops(list, { ...q, tags: [...(q.tags ?? []), tag] })) expect(base.has(s)).toBe(true);
        for (const s of filterShops(list, { ...q, q: `${q.q ?? ''} 店` })) expect(base.has(s)).toBe(true);
        const wider = new Set(filterShops(list, { ...q, price: q.price?.length ? [...q.price, price] : [] }));
        for (const s of base) expect(wider.has(s)).toBe(true);
      }),
    );
  });

  it('關鍵字不分大小寫、前後空白與全半形', () => {
    fc.assert(
      fc.property(shops, (list) => {
        expect(ids(filterShops(list, { q: 'subway' }))).toEqual(ids(filterShops(list, { q: '  ＳＵＢＷＡＹ ' })));
      }),
    );
  });
});

describe('sortShops', () => {
  const origin = fc.record({ lat: fc.double({ min: 25.03, max: 25.06, noNaN: true }), lng: fc.double({ min: 121.5, max: 121.55, noNaN: true }) });

  it('結果是輸入的排列，排序鍵不遞減，且不修改輸入', () => {
    fc.assert(
      fc.property(shops, fc.constantFrom(...SORT_KEYS), origin, (list, sort, o) => {
        const before = ids(list);
        const out = sortShops(list, sort, o);
        expect(ids(list)).toEqual(before);
        expect([...ids(out)].sort()).toEqual([...before].sort());
        const key = (s: (typeof list)[number]) =>
          sort === 'spend' ? (s.averageSpend ?? priceInfo[s.price].min) : sort === 'distance' ? distanceMeters(o, s.location) : (s.walkMinutes ?? Infinity);
        for (let i = 1; i < out.length; i++) expect(key(out[i - 1])).toBeLessThanOrEqual(key(out[i]));
      }),
    );
  });

  it('順序固定：不論輸入順序，排出來都一樣（連鎖店同名同區也一樣）', () => {
    fc.assert(
      fc.property(shops, fc.constantFrom(...SORT_KEYS), origin, (list, sort, o) => {
        expect(ids(sortShops([...list].reverse(), sort, o))).toEqual(ids(sortShops(list, sort, o)));
      }),
      { numRuns: 1000 },
    );
  });
});
