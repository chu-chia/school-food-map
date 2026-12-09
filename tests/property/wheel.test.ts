import fc from 'fast-check';
import { describe, expect, it } from 'vitest';

import { indexAtPointer, parseWheelCsv, pickCandidates, spinTarget } from '../../src/domain/wheel';

// 轉盤：原始版本以 0° 計算但指針在正上方，結果差 90°。這裡保證「指針指的就是抽中的那格」

const rand = fc.double({ min: 0, max: 1, maxExcluded: true, noNaN: true });

describe('spinTarget / indexAtPointer', () => {
  it('任何目前角度、格數、抽中格與亂數下，停下時指針都指在抽中的那一格', () => {
    fc.assert(
      fc.property(
        fc.double({ min: -1e6, max: 1e6, noNaN: true }),
        fc.integer({ min: 1, max: 500 }).chain((count) => fc.tuple(fc.constant(count), fc.integer({ min: 0, max: count - 1 }))),
        rand,
        fc.integer({ min: 0, max: 20 }),
        (current, [count, index], r, turns) => {
          const target = spinTarget(current, count, index, () => r, turns);
          expect(indexAtPointer(target, count)).toBe(index);
          // 一定往順時針轉，且至少轉滿指定圈數
          expect(target - current).toBeGreaterThanOrEqual(turns * 360);
          expect(target - current).toBeLessThan((turns + 1) * 360);
        },
      ),
      { numRuns: 3000 },
    );
  });

  it('連續轉很多次（角度累積變大）仍然準確', () => {
    fc.assert(
      fc.property(fc.integer({ min: 2, max: 12 }), fc.array(fc.tuple(fc.nat(), rand), { minLength: 1, maxLength: 200 }), (count, spins) => {
        let rotation = 0;
        for (const [k, r] of spins) {
          const index = k % count;
          rotation = spinTarget(rotation, count, index, () => r);
          expect(indexAtPointer(rotation, count)).toBe(index);
        }
      }),
    );
  });

  it('指針結果永遠是合法格號', () => {
    fc.assert(
      fc.property(fc.double({ min: -1e9, max: 1e9, noNaN: true }), fc.integer({ min: 1, max: 500 }), (rotation, count) => {
        const i = indexAtPointer(rotation, count);
        expect(Number.isInteger(i) && i >= 0 && i < count).toBe(true);
      }),
    );
  });
});

describe('pickCandidates', () => {
  it('挑出 min(n, 池子大小) 個不重複的項目，全都來自池子，且不修改池子', () => {
    fc.assert(
      fc.property(fc.uniqueArray(fc.integer(), { maxLength: 40 }), fc.nat({ max: 50 }), fc.infiniteStream(rand), (pool, n, stream) => {
        const before = [...pool];
        const it = stream[Symbol.iterator]();
        const out = pickCandidates(pool, n, () => it.next().value);
        expect(pool).toEqual(before);
        expect(out.length).toBe(Math.min(n, pool.length));
        expect(new Set(out).size).toBe(out.length);
        for (const x of out) expect(pool).toContain(x);
      }),
    );
  });
});

describe('parseWheelCsv', () => {
  const cell = fc.oneof(fc.string({ maxLength: 12 }), fc.constantFrom('https://maps.app.goo.gl/x', 'javascript:alert(1)', '', ' 拉麵 '));
  const csv = fc
    .tuple(fc.option(fc.constantFrom('標題,筆記,網址', 'name,url', '名稱,連結'), { nil: undefined }), fc.array(fc.array(cell, { minLength: 1, maxLength: 4 }), { maxLength: 30 }))
    .map(([header, rows]) =>
      [header, ...rows.map((r) => r.map((c) => `"${c.replaceAll('"', '""')}"`).join(','))].filter((x) => x !== undefined).join('\n'),
    );

  it('任何 CSV 都不會丟例外；名稱非空且已去空白、網址只接受 http(s)、key 不重複、最多 500 筆', () => {
    fc.assert(
      fc.property(fc.oneof(csv, fc.string({ maxLength: 200 })), (text) => {
        const items = parseWheelCsv(text);
        expect(items.length).toBeLessThanOrEqual(500);
        expect(new Set(items.map((i) => i.key)).size).toBe(items.length);
        for (const i of items) {
          expect(i.label).toBe(i.label.trim());
          expect(i.label.length).toBeGreaterThan(0);
          if (i.url !== undefined) expect(i.url).toMatch(/^https?:\/\//);
        }
      }),
      { numRuns: 1000 },
    );
  });

  it('超過 500 筆時只取前 500 筆', () => {
    const text = ['名稱', ...Array.from({ length: 800 }, (_, i) => `店${i}`)].join('\n');
    const items = parseWheelCsv(text);
    expect(items.length).toBe(500);
    expect(items[499].label).toBe('店499');
  });
});
