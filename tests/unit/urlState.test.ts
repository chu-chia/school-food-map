import { describe, expect, it } from 'vitest';

import { DEFAULT_FILTERS, hasActiveFilters, parseFilters, serializeFilters, toShopQuery } from '../../src/domain/urlState';

const parse = (qs: string) => parseFilters(new URLSearchParams(qs));

describe('parseFilters', () => {
  it('解析合法參數', () => {
    expect(parse('price=g,y&zone=A,C&types=cafe&tags=wifi&q=%E7%89%9B%E8%82%89%E9%BA%B5&open=1&pick=1&sort=spend')).toEqual({
      price: ['g', 'y'],
      zone: ['A', 'C'],
      types: ['cafe'],
      tags: ['wifi'],
      q: '牛肉麵',
      open: true,
      pick: true,
      sort: 'spend',
    });
  });

  it('未知值忽略、重複值去重、依固定順序排列', () => {
    expect(parse('price=y,x,g,y&zone=Z&types=cafe,pizza&sort=hot')).toEqual({
      ...DEFAULT_FILTERS,
      price: ['g', 'y'],
      types: ['cafe'],
    });
  });

  it('沒有參數時為預設值', () => {
    expect(parse('')).toEqual(DEFAULT_FILTERS);
  });
});

describe('serializeFilters', () => {
  it('預設值不寫入網址', () => {
    expect(serializeFilters(DEFAULT_FILTERS).toString()).toBe('');
  });

  it('陣列順序固定，g,y 與 y,g 結果相同', () => {
    const a = serializeFilters({ ...DEFAULT_FILTERS, price: ['y', 'g'] }).toString();
    const b = serializeFilters({ ...DEFAULT_FILTERS, price: ['g', 'y'] }).toString();
    expect(a).toBe(b);
    expect(decodeURIComponent(a)).toBe('price=g,y');
  });

  it('多個區域依固定順序寫入網址', () => {
    const value = serializeFilters({ ...DEFAULT_FILTERS, zone: ['E', 'A', 'C'] }).toString();
    expect(decodeURIComponent(value)).toBe('zone=A,C,E');
  });

  it('解析後再序列化可還原', () => {
    const qs = 'price=g%2Cy&zone=A&open=1';
    expect(serializeFilters(parse(qs)).toString()).toBe(qs);
  });
});

describe('toShopQuery / hasActiveFilters', () => {
  it('不含 open，且只帶有值的欄位', () => {
    expect(toShopQuery({ ...DEFAULT_FILTERS, price: ['y', 'g'], open: true })).toEqual({ sort: 'walk', price: ['g', 'y'] });
  });

  it('只改排序不算有篩選條件', () => {
    expect(hasActiveFilters({ ...DEFAULT_FILTERS, sort: 'spend' })).toBe(false);
    expect(hasActiveFilters({ ...DEFAULT_FILTERS, open: true })).toBe(true);
  });
});

describe('toShopQuery（位置）', () => {
  const loc = { lat: 25.042345678, lng: 121.525678912 };
  it('只有依距離排序時才帶位置，並四捨五入到小數 4 位', () => {
    expect(toShopQuery({ ...DEFAULT_FILTERS, sort: 'distance' }, loc).near).toEqual({ lat: 25.0423, lng: 121.5257 });
    expect(toShopQuery({ ...DEFAULT_FILTERS, sort: 'walk' }, loc).near).toBeUndefined();
  });
});
