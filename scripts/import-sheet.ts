// 把試算表匯出的 CSV 轉成 public/data/shops.json（開發文件 §9.2）
// 只匯入 include 欄填了 v 的列；任何一列有錯就不寫檔，並列出試算表列號
// 用法：npm run data:import -- [CSV 路徑，預設 data/shops.csv] [--dry-run] [--draft]
// --draft：資料尚未實地確認，清空確認日與確認人，網站會標示「尚未實地確認」
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import Papa from 'papaparse';

import { datasetSchema, shopSchema } from '../src/data/schema';
import type { ShopHours, Weekday } from '../src/domain/types';
import { parseHoursShorthand } from './lib/hours';
import { INCLUDE_VALUES, type SheetRow } from './lib/sheet';
import { estimateWalk } from './lib/zones';

const args = process.argv.slice(2);
const dryRun = args.includes('--dry-run');
const draft = args.includes('--draft');
const csvPath = resolve(args.find((a) => !a.startsWith('--')) ?? 'data/shops.csv');
const outPath = resolve(import.meta.dirname, '..', 'public', 'data', 'shops.json');
const routesDir = resolve(import.meta.dirname, '..', 'public', 'data', 'routes');

/** 已有預算路線（npm run routes:build）就用實際路線的步行時間，否則用直線距離估計 */
function walkFor(id: string, location: { lat: number; lng: number }) {
  const file = resolve(routesDir, `${id}.geojson`);
  if (existsSync(file)) {
    const { properties } = JSON.parse(readFileSync(file, 'utf8'));
    return { walkMeters: properties.distanceMeters as number, walkMinutes: properties.durationMinutes as number };
  }
  return estimateWalk(location);
}

const list = (s: string, sep = /[,，]/) => s.split(sep).map((x) => x.trim()).filter(Boolean);
const num = (s: string) => (s.trim() === '' ? undefined : Number(s.replace(/[$,]/g, '')));

/** 補上缺少的「臺北市」前綴，統一寫成「臺」 */
function normalizeAddress(s: string): string {
  const a = s.trim().replace(/^台北市/, '臺北市');
  return a && !a.startsWith('臺北市') ? `臺北市${a}` : a;
}

/** "1:1,3; 2:-1" → 每月第 1、3 個週一與最後一個週二公休 */
function parseMonthly(s: string): ShopHours['monthlyClosures'] {
  if (!s.trim()) return undefined;
  return list(s, /[;；]/).map((part) => {
    const m = /^([0-6])\s*:\s*(-?\d(?:\s*,\s*-?\d)*)$/.exec(part);
    if (!m) throw new Error(`monthlyClosures「${part}」須為「星期:第幾個」，例如 1:1,3`);
    return { weekday: Number(m[1]) as Weekday, nth: list(m[2]).map(Number) as (1 | 2 | 3 | 4 | 5 | -1)[] };
  });
}

function rowToShop(row: SheetRow) {
  const hoursStatus = (row.hoursStatus.trim() || (row.hours.trim() ? 'estimated' : 'unknown')) as ShopHours['status'];
  if (hoursStatus !== 'unknown' && !row.hours.trim()) throw new Error('hours 空白時，hoursStatus 須為 unknown');

  const exceptions = list(row.closedDates).map((date) => ({ date, closed: true }));
  const location = { lat: Number(row.lat), lng: Number(row.lng) };
  const walk = walkFor(row.id.trim(), location);

  const shop = {
    id: row.id.trim(),
    name: row.name.trim(),
    branch: row.branch.trim() || undefined,
    types: list(row.types),
    price: row.price.trim().toLowerCase(),
    averageSpend: num(row.averageSpend),
    priceNote: row.priceNote.trim() || undefined,
    zone: row.zone.trim().toUpperCase(),
    address: normalizeAddress(row.address),
    location,
    description: row.description.trim(),
    tips: list(row.tips, /\s*[|\n]\s*/).length ? list(row.tips, /\s*[|\n]\s*/) : undefined,
    tags: list(row.tags),
    hours: {
      status: hoursStatus,
      weekly: hoursStatus === 'unknown' ? {} : parseHoursShorthand(row.hours),
      monthlyClosures: parseMonthly(row.monthlyClosures),
      exceptions: exceptions.length ? exceptions : undefined,
      note: row.hoursNote.trim() || undefined,
    },
    status: row.status.trim() || 'active',
    ...walk,
    googlePlaceId: row.googlePlaceId.trim() || undefined,
    // 確認日只在真的實地確認過時填寫；草稿模式一律清空
    updatedAt: draft ? undefined : row.updatedAt.trim() || undefined,
    verifiedBy: draft ? undefined : row.verifiedBy.trim() || undefined,
  };
  // schema 會把 weekly 的 key 轉回字串再驗證，這裡先轉成 JSON 物件的形式
  return JSON.parse(JSON.stringify(shop));
}

function main() {
  const text = readFileSync(csvPath, 'utf8').replace(/^﻿/, '');
  const parsed = Papa.parse<SheetRow>(text, { header: true, skipEmptyLines: true, transformHeader: (h) => h.trim() });
  if (parsed.errors.length) {
    for (const e of parsed.errors) console.error(`✗ CSV 格式錯誤（第 ${(e.row ?? 0) + 2} 列）：${e.message}`);
    process.exit(1);
  }

  const shops: unknown[] = [];
  const problems: string[] = [];
  parsed.data.forEach((raw, i) => {
    const row = Object.fromEntries(Object.entries(raw).map(([k, v]) => [k, v ?? ''])) as SheetRow;
    if (!INCLUDE_VALUES.has((row.include ?? '').trim())) return;
    const line = i + 2; // 第 1 列是標題
    const label = `第 ${line} 列 ${row.name || '(無店名)'}`;
    try {
      const shop = rowToShop(row);
      const result = shopSchema.safeParse(shop);
      if (!result.success) {
        for (const issue of result.error.issues) problems.push(`${label}｜${issue.path.join('.') || '整列'}：${issue.message}`);
      } else {
        shops.push(shop);
      }
    } catch (e) {
      problems.push(`${label}｜${e instanceof Error ? e.message : e}`);
    }
  });

  if (problems.length) {
    console.error(`✗ 有 ${problems.length} 個問題，未寫入 shops.json：`);
    for (const p of problems) console.error(`  - ${p}`);
    process.exit(1);
  }
  if (!shops.length) {
    console.error('✗ 沒有任何列的 include 欄填 v，未寫入 shops.json');
    process.exit(1);
  }

  const dataset = {
    schemaVersion: 2,
    ...(draft ? { draft: true } : {}),
    generatedAt: new Date(Date.now() + 8 * 3600_000).toISOString().replace('Z', '+08:00').replace(/\.\d+/, ''),
    shops,
  };
  const check = datasetSchema.safeParse(dataset);
  if (!check.success) {
    console.error('✗ 資料集驗證失敗：');
    for (const issue of check.error.issues) console.error(`  - ${issue.path.join('.')}：${issue.message}`);
    process.exit(1);
  }

  if (dryRun) {
    console.log(`✓ 檢查通過：${shops.length} 間${draft ? '（草稿）' : ''}（--dry-run，未寫檔）`);
    return;
  }
  writeFileSync(outPath, JSON.stringify(dataset, null, 2) + '\n');
  console.log(`✓ 已匯入 ${shops.length} 間${draft ? '（草稿：尚未實地確認）' : ''} → ${outPath}`);
}

main();
