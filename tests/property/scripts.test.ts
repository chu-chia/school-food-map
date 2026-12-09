import fc from 'fast-check';
import { describe, expect, it } from 'vitest';

import { formatHoursShorthand, osmToWeekly, parseHoursShorthand, type Weekly } from '../../scripts/lib/hours';
import { buildGraph, pathTo, shortestPaths, simplify } from '../../scripts/lib/routing';
import { voronoiCells } from '../../scripts/lib/voronoi';
import { distanceMeters, pointInPolygon } from '../../src/domain/geo';
import type { LatLng, TimeRange, Weekday } from '../../src/domain/types';
import { hhmm } from './arbitraries';

// 資料處理腳本的不變量（匯入試算表、OSM 營業時間、分區、步行路線）

const range: fc.Arbitrary<TimeRange> = fc
  .tuple(fc.integer({ min: 0, max: 1439 }), fc.integer({ min: 0, max: 1440 }))
  .map(([o, c]) => ({ open: hhmm(o), close: hhmm(c) }));

/** 沒有空陣列的 weekly（空陣列與「沒寫」同義，都是公休） */
const weekly: fc.Arbitrary<Weekly> = fc
  .dictionary(fc.constantFrom('0', '1', '2', '3', '4', '5', '6'), fc.array(range, { minLength: 1, maxLength: 3 }))
  .map((rec) => Object.fromEntries(Object.entries(rec).map(([k, v]) => [Number(k), v])) as Weekly);

const sortKeys = (w: Weekly) => Object.fromEntries(Object.entries(w).sort(([a], [b]) => Number(a) - Number(b)));

describe('營業時間簡寫（試算表）', () => {
  it('format 後再 parse 得回同一份 weekly', () => {
    fc.assert(
      fc.property(weekly, (w) => {
        expect(sortKeys(parseHoursShorthand(formatHoursShorthand(w)))).toEqual(sortKeys(w));
      }),
      { numRuns: 2000 },
    );
  });

  it('25:00–29:59（OSM 寫法的凌晨）換算成 01:00–05:59', () => {
    fc.assert(
      fc.property(fc.integer({ min: 25 * 60, max: 29 * 60 + 59 }), (m) => {
        const w = parseHoursShorthand(`1 18:00-${hhmm(m)}`);
        expect(w[1]).toEqual([{ open: '18:00', close: hhmm(m - 1440) }]);
      }),
    );
  });

  it('後面的群組覆蓋前面同一天；「休」刪除那天', () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 6 }), range, range, (d, a, b) => {
        const w = parseHoursShorthand(`0-6 ${a.open}-${a.close} | ${d} ${b.open}-${b.close} | ${(d + 1) % 7} 休`);
        expect(w[d as Weekday]).toEqual([b]);
        expect(w[((d + 1) % 7) as Weekday]).toBeUndefined();
      }),
    );
  });
});

describe('OSM opening_hours', () => {
  const OSM = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];
  /** 用 OSM 語法寫出 weekly（每天一條規則） */
  const toOsm = (w: Weekly) =>
    Object.entries(w)
      .map(([d, rs]) => `${OSM[Number(d)]} ${rs!.map((r) => `${r.open}-${r.close}`).join(',')}`)
      .join('; ');

  it('每天一條規則的 OSM 字串轉回原本的 weekly', () => {
    fc.assert(
      fc.property(weekly.filter((w) => Object.keys(w).length > 0), (w) => {
        expect(sortKeys(osmToWeekly(toOsm(w))!)).toEqual(sortKeys(w));
      }),
      { numRuns: 1000 },
    );
  });

  it('任何字串都不會丟例外（看不懂就回傳 null 交給人工）', () => {
    fc.assert(
      fc.property(fc.string({ maxLength: 60 }), (s) => {
        expect(() => osmToWeekly(s)).not.toThrow();
      }),
      { numRuns: 2000 },
    );
  });
});

describe('geo', () => {
  const p = fc.record({ lat: fc.double({ min: 25, max: 25.1, noNaN: true }), lng: fc.double({ min: 121.45, max: 121.6, noNaN: true }) });

  it('距離：非負、對稱、自己到自己為 0、滿足三角不等式', () => {
    fc.assert(
      fc.property(p, p, p, (a, b, c) => {
        expect(distanceMeters(a, b)).toBeGreaterThanOrEqual(0);
        expect(distanceMeters(a, b)).toBeCloseTo(distanceMeters(b, a), 6);
        expect(distanceMeters(a, a)).toBe(0);
        expect(distanceMeters(a, c)).toBeLessThanOrEqual(distanceMeters(a, b) + distanceMeters(b, c) + 1e-6);
      }),
    );
  });

  it('點在矩形內 ⇔ pointInPolygon 為 true（不論頂點起點與方向）', () => {
    fc.assert(
      fc.property(p, p, p, fc.nat({ max: 3 }), fc.boolean(), (a, b, q, rot, reverse) => {
        const [w, e] = [Math.min(a.lng, b.lng), Math.max(a.lng, b.lng)];
        const [s, n] = [Math.min(a.lat, b.lat), Math.max(a.lat, b.lat)];
        fc.pre(w < q.lng && q.lng < e && s < q.lat && q.lat < n ? true : q.lng < w || q.lng > e || q.lat < s || q.lat > n);
        let ring = [[w, s], [e, s], [e, n], [w, n]];
        ring = [...ring.slice(rot), ...ring.slice(0, rot)];
        if (reverse) ring.reverse();
        const inside = pointInPolygon(q, { type: 'Polygon', coordinates: [[...ring, ring[0]]] });
        expect(inside).toBe(w < q.lng && q.lng < e && s < q.lat && q.lat < n);
      }),
      { numRuns: 1000 },
    );
  });
});

describe('voronoi 分區', () => {
  const bbox = { south: 25.035, west: 121.51, north: 25.05, east: 121.54 };
  const center = fc.record({ lat: fc.double({ min: bbox.south, max: bbox.north, noNaN: true }), lng: fc.double({ min: bbox.west, max: bbox.east, noNaN: true }) });
  // 查詢點不放在外框上（射線法對邊界上的點沒有定義）
  const inner = fc.record({ lat: fc.double({ min: 25.0351, max: 25.0499, noNaN: true }), lng: fc.double({ min: 121.5101, max: 121.5399, noNaN: true }) });

  it('範圍內任一點只落在「離它最近的中心」那一區', () => {
    fc.assert(
      fc.property(fc.uniqueArray(center, { minLength: 2, maxLength: 6, selector: (c) => `${c.lat},${c.lng}` }), inner, (centers, q) => {
        const k = Math.cos((((bbox.south + bbox.north) / 2) * Math.PI) / 180);
        const d2 = (c: LatLng) => ((c.lng - q.lng) * k) ** 2 + (c.lat - q.lat) ** 2;
        const dists = centers.map(d2);
        const best = dists.indexOf(Math.min(...dists));
        // 離兩個中心幾乎等距的點（邊界上）不判斷
        fc.pre(dists.every((d, i) => i === best || d - dists[best] > 1e-12));
        const cells = voronoiCells(centers, bbox);
        for (const cell of cells) expect(cell.length).toBeGreaterThanOrEqual(3); // 每個中心都有自己的區塊
        const hits = cells.map((cell) => pointInPolygon(q, { type: 'Polygon', coordinates: [[...cell, cell[0]].map((c) => [c.lng, c.lat])] }));
        expect(hits.filter(Boolean).length).toBe(1);
        expect(hits[best]).toBe(true);
      }),
      { numRuns: 1000 },
    );
  });
});

describe('步行路網', () => {
  /** 小型隨機圖：節點散在約 1 公里內，邊隨機連 */
  const graphInput = fc.integer({ min: 2, max: 12 }).chain((n) =>
    fc.tuple(
      fc.array(fc.record({ lat: fc.double({ min: 25.04, max: 25.05, noNaN: true }), lng: fc.double({ min: 121.52, max: 121.53, noNaN: true }) }), { minLength: n, maxLength: n }),
      fc.array(fc.record({ nodes: fc.array(fc.integer({ min: 0, max: n - 1 }), { minLength: 2, maxLength: 4 }), factor: fc.option(fc.double({ min: 1, max: 3, noNaN: true }), { nil: undefined }) }), { maxLength: 15 }),
    ),
  );

  it('Dijkstra 的距離等於暴力 Bellman-Ford，且 pathTo 走出的路徑長度等於該距離', () => {
    fc.assert(
      fc.property(graphInput, ([coords, ways]) => {
        const nodes = new Map(coords.map((c, i) => [i, c] as [number, LatLng]));
        const g = buildGraph(nodes, ways);
        const source = 0;
        const { dist, prev } = shortestPaths(g, source);

        const bf = new Map<number, number>([[source, 0]]);
        for (let round = 0; round < coords.length; round++) {
          for (const [u, list] of g.edges) {
            const du = bf.get(u);
            if (du === undefined) continue;
            for (const { to, w } of list) if (du + w < (bf.get(to) ?? Infinity)) bf.set(to, du + w);
          }
        }
        expect([...dist.keys()].sort()).toEqual([...bf.keys()].sort());
        for (const [v, d] of bf) {
          expect(dist.get(v)).toBeCloseTo(d, 9);
          const path = pathTo(prev, source, v);
          expect(path[0]).toBe(source);
          expect(path.at(-1)).toBe(v);
          let len = 0;
          // 兩點間可能有多條平行的路，取最短那條
          for (let i = 1; i < path.length; i++) len += Math.min(...g.edges.get(path[i - 1])!.filter((e) => e.to === path[i]).map((e) => e.w));
          expect(len).toBeCloseTo(d, 9);
        }
      }),
      { numRuns: 1000 },
    );
  });

  it('Douglas–Peucker：保留頭尾、只刪點不改點、順序不變', () => {
    fc.assert(
      fc.property(fc.array(fc.record({ lat: fc.double({ min: 25.04, max: 25.05, noNaN: true }), lng: fc.double({ min: 121.52, max: 121.53, noNaN: true }) }), { maxLength: 30 }), fc.double({ min: 0, max: 50, noNaN: true }), (pts, tol) => {
        const out = simplify(pts, tol);
        if (pts.length <= 2) {
          expect(out).toEqual(pts);
          return;
        }
        expect(out[0]).toBe(pts[0]);
        expect(out.at(-1)).toBe(pts.at(-1));
        let j = 0;
        for (const q of out) {
          while (j < pts.length && pts[j] !== q) j++;
          expect(j).toBeLessThan(pts.length);
        }
      }),
    );
  });
});
