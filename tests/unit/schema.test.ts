import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

import { datasetSchema, shopSchema } from '../../src/data/schema';

const dataset = JSON.parse(readFileSync(resolve(import.meta.dirname, '../../public/data/shops.json'), 'utf8'));
const valid = dataset.shops[0];
const messages = (shop: unknown) => {
  const r = shopSchema.safeParse(shop);
  return r.success ? [] : r.error.issues.map((i) => i.message);
};

describe('shopSchema', () => {
  it('範例資料通過驗證，weekly 的 key 轉成數字', () => {
    const parsed = datasetSchema.parse(dataset);
    expect(Object.keys(parsed.shops[0].hours.weekly).every((k) => /^[0-6]$/.test(k))).toBe(true);
    expect(parsed.shops[0].hours.weekly[1]).toBeDefined();
  });

  it('擋下互斥標籤', () => {
    expect(messages({ ...valid, tags: ['dine-in', 'takeout-only'] })).toContain('「可內用」與「僅外帶」不可並存');
    expect(messages({ ...valid, tags: ['cash-only', 'credit-card'] })).toContain('「只收現金」不可與其他付款方式並存');
  });

  it('擋下平均花費與價位不符', () => {
    expect(messages({ ...valid, price: 'g', averageSpend: 200 })[0]).toMatch(/不在價位 g/);
  });

  it('擋下未知標籤、超出台北範圍的座標、錯誤時間格式、非 slug 的 id', () => {
    expect(messages({ ...valid, tags: ['wifi', 'WiFi'] })).not.toHaveLength(0);
    expect(messages({ ...valid, location: { lat: 24.1, lng: 120.6 } })).not.toHaveLength(0);
    expect(messages({ ...valid, hours: { status: 'verified', weekly: { 1: [{ open: '8:00', close: '25:00' }] } } })).not.toHaveLength(0);
    expect(messages({ ...valid, id: 'Demo Shop' })).not.toHaveLength(0);
  });

  it('擋下重複的 id', () => {
    const r = datasetSchema.safeParse({ ...dataset, shops: [valid, valid] });
    expect(r.success).toBe(false);
  });
});
