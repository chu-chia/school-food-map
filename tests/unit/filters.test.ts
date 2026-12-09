import { describe, expect, it } from 'vitest';

import { filterShops, sortShops } from '../../src/domain/filters';
import type { Shop } from '../../src/domain/types';

const base: Omit<Shop, 'id' | 'name'> = {
  types: ['meal'],
  price: 'g',
  zone: 'A',
  address: '臺北市',
  location: { lat: 25.0424, lng: 121.5256 },
  description: '好吃',
  tags: [],
  hours: { status: 'unknown', weekly: {} },
  status: 'active',
  updatedAt: '2026-09-24',
};
const make = (id: string, patch: Partial<Shop>): Shop => ({ ...base, id, name: id, ...patch });

const shops = [
  make('a', { price: 'g', zone: 'A', types: ['cafe', 'dessert'], tags: ['power-outlet', 'wifi'], walkMinutes: 3 }),
  make('b', { price: 'y', zone: 'A', types: ['meal'], tags: ['wifi'], walkMinutes: 5, averageSpend: 250 }),
  make('c', { price: 'o', zone: 'C', types: ['dessert'], tags: ['power-outlet'], walkMinutes: 10, averageSpend: 400 }),
  make('d', { price: 'g', zone: 'E', types: ['snack'], name: '劉山東牛肉麵', description: '紅燒牛肉麵', walkMinutes: 18 }),
  make('closed', { status: 'closed' }),
];
const ids = (list: Shop[]) => list.map((s) => s.id);

describe('filterShops', () => {
  it('排除已歇業的店家', () => {
    expect(ids(filterShops(shops, {}))).not.toContain('closed');
  });

  it('同一參數內為 OR', () => {
    expect(ids(filterShops(shops, { price: ['g', 'y'] }))).toEqual(['a', 'b', 'd']);
    expect(ids(filterShops(shops, { types: ['cafe', 'snack'] }))).toEqual(['a', 'd']);
  });

  it('不同參數之間為 AND', () => {
    expect(ids(filterShops(shops, { price: ['g', 'y'], zone: ['A'], types: ['meal'] }))).toEqual(['b']);
  });

  it('區域可複選，同一參數內為 OR', () => {
    expect(ids(filterShops(shops, { zone: ['A', 'C'] }))).toEqual(['a', 'b', 'c']);
  });

  it('tags 採 AND', () => {
    expect(ids(filterShops(shops, { tags: ['power-outlet', 'wifi'] }))).toEqual(['a']);
  });

  it('關鍵字比對店名、描述、類型與標籤顯示文字；多個關鍵字須全部符合', () => {
    expect(ids(filterShops(shops, { q: '牛肉麵' }))).toEqual(['d']);
    expect(ids(filterShops(shops, { q: '插座' }))).toEqual(['a', 'c']);
    expect(ids(filterShops(shops, { q: '甜點 插座' }))).toEqual(['a', 'c']);
    expect(ids(filterShops(shops, { q: '咖啡 插座' }))).toEqual(['a']);
    expect(ids(filterShops(shops, { q: '   ' }))).toHaveLength(4);
  });
});

describe('sortShops', () => {
  it('預設依步行時間排序', () => {
    expect(ids(sortShops(shops.slice(0, 4).reverse()))).toEqual(['a', 'b', 'c', 'd']);
  });

  it('依平均花費排序，沒有平均花費時以價位下限估計', () => {
    expect(ids(sortShops(shops.slice(0, 4), 'spend'))).toEqual(['a', 'd', 'b', 'c']);
  });

  it('依距離排序但沒有定位時，退回步行時間', () => {
    expect(ids(sortShops(shops.slice(0, 4).reverse(), 'distance'))).toEqual(['a', 'b', 'c', 'd']);
  });
});

describe('sortShops（依距離）', () => {
  it('有起點時依直線距離排序', () => {
    const origin = { lat: 25.0424, lng: 121.5256 };
    const near = make('near', { location: { lat: 25.0425, lng: 121.5256 }, walkMinutes: 30 });
    const far = make('far', { location: { lat: 25.05, lng: 121.53 }, walkMinutes: 1 });
    expect(ids(sortShops([far, near], 'distance', origin))).toEqual(['near', 'far']);
  });
});
