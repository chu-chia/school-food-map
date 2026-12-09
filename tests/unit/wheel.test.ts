import { describe, expect, it } from 'vitest';

import { indexAtPointer, parseWheelCsv, pickCandidates, spinTarget } from '../../src/domain/wheel';

// 可重現的亂數
function seeded(seed: number) {
  let s = seed;
  return () => ((s = (s * 1664525 + 1013904223) % 2 ** 32) / 2 ** 32);
}

describe('spinTarget / indexAtPointer', () => {
  it('轉完後指針一定指向抽中的那一格（各種格數、起始角度）', () => {
    const rand = seeded(42);
    for (const count of [2, 3, 5, 8, 12]) {
      let rotation = 0;
      for (let k = 0; k < 50; k++) {
        const index = Math.floor(rand() * count);
        rotation = spinTarget(rotation, count, index, rand);
        expect(indexAtPointer(rotation, count)).toBe(index);
      }
    }
  });

  it('每次至少多轉 6 圈，而且只會往順時針方向轉', () => {
    const next = spinTarget(123, 8, 3, () => 0.5);
    expect(next - 123).toBeGreaterThanOrEqual(6 * 360);
    expect(next - 123).toBeLessThan(7 * 360);
  });

  it('沒轉動時，正上方是第 0 格', () => {
    expect(indexAtPointer(0, 8)).toBe(0);
    expect(indexAtPointer(-50, 8)).toBe(1); // 逆時針 50 度 → 第 1 格轉到上方
  });
});

describe('pickCandidates', () => {
  it('挑出指定數量且不重複', () => {
    const pool = Array.from({ length: 30 }, (_, i) => i);
    const picked = pickCandidates(pool, 8, seeded(1));
    expect(picked).toHaveLength(8);
    expect(new Set(picked).size).toBe(8);
    expect(picked.every((x) => pool.includes(x))).toBe(true);
  });

  it('池子不夠時全部使用，且不改動原陣列', () => {
    const pool = [1, 2, 3];
    expect(pickCandidates(pool, 8).sort()).toEqual([1, 2, 3]);
    expect(pool).toEqual([1, 2, 3]);
  });
});

describe('parseWheelCsv', () => {
  it('解析 Google 地圖清單匯出格式（含 BOM、空白列）', () => {
    const csv = '﻿標題,筆記,網址,標籤,留言\n,,,,\n芝山岩牛肉麵,,https://www.google.com/maps/place/abc,,\n"串在一起,中山店",,https://maps.google.com/x,,\n';
    expect(parseWheelCsv(csv)).toEqual([
      { key: 'csv-0', label: '芝山岩牛肉麵', url: 'https://www.google.com/maps/place/abc' },
      { key: 'csv-1', label: '串在一起,中山店', url: 'https://maps.google.com/x' },
    ]);
  });

  it('沒有標題列的「名稱, 網址」格式，網址無效時忽略網址', () => {
    expect(parseWheelCsv('早餐店,https://a.com\n便當店,not-a-url')).toEqual([
      { key: 'csv-0', label: '早餐店', url: 'https://a.com' },
      { key: 'csv-1', label: '便當店', url: undefined },
    ]);
  });

  it('空檔案回傳空陣列', () => {
    expect(parseWheelCsv('')).toEqual([]);
  });
});
