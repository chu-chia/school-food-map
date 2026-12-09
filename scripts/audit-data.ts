// 店家內容品質健檢：只產出報告，不修改或刪除資料
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { parseDataset } from '../src/data/schema';
import { distanceMeters } from '../src/domain/geo';
import type { Shop } from '../src/domain/types';

const file = resolve(import.meta.dirname, '..', 'public/data/shops.json');
const shops = parseDataset(JSON.parse(readFileSync(file, 'utf8'))).shops;

const normalizedName = (shop: Shop) =>
  shop.name.normalize('NFKC').toLocaleLowerCase('zh-TW').replace(/[\s·・()（）－—–-]/g, '');

const count = (test: (shop: Shop) => boolean) => shops.filter(test).length;
const stats = [
  ['營業時間未知', count((s) => s.hours.status === 'unknown')],
  ['營業時間為估計值', count((s) => s.hours.status === 'estimated')],
  ['缺少資料確認日期', count((s) => !s.updatedAt)],
  ['使用套版介紹', count((s) => s.description.includes('是北商周邊的'))],
  ['沒有照片', count((s) => !s.photos?.length)],
  ['沒有 Google Place ID', count((s) => !s.googlePlaceId)],
  ['地址缺少門牌數字', count((s) => !/\d/.test(s.address))],
] as const;

interface DuplicateCandidate {
  a: Shop;
  b: Shop;
  meters: number;
  reason: string;
}

const duplicates: DuplicateCandidate[] = [];
for (let i = 0; i < shops.length; i++) {
  for (let j = i + 1; j < shops.length; j++) {
    const a = shops[i];
    const b = shops[j];
    const meters = distanceMeters(a.location, b.location);
    const sameName = normalizedName(a) === normalizedName(b);
    if ((sameName && meters <= 35) || meters <= 3) {
      duplicates.push({
        a,
        b,
        meters,
        reason: sameName ? '同名且距離接近' : '座標幾乎重疊',
      });
    }
  }
}

console.log(`店家資料品質報告（${shops.length} 間）`);
for (const [label, value] of stats) {
  const percent = ((value / shops.length) * 100).toFixed(1);
  console.log(`- ${label}：${value}（${percent}%）`);
}

console.log(`\n疑似重複：${duplicates.length} 組（需人工確認，不應直接刪除）`);
for (const { a, b, meters, reason } of duplicates) {
  console.log(`- ${reason}、相距 ${Math.round(meters)}m：${a.name}（${a.id}） ↔ ${b.name}（${b.id}）`);
}
