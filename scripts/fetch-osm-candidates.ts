// 從 OpenStreetMap 抓北商周邊的餐飲店家，產生候選清單 data/osm-candidates.csv
// 資料授權：ODbL，使用時須標示「© OpenStreetMap contributors」（開發文件 §9.1）
// 用法：npm run data:fetch-osm
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import Papa from 'papaparse';

import { distanceMeters } from '../src/domain/geo';
import type { ShopTag, ShopType } from '../src/domain/types';
import { formatHoursShorthand, osmToWeekly } from './lib/hours';
import { SHEET_COLUMNS, type SheetRow } from './lib/sheet';
import { estimateWalk, nearestZone } from './lib/zones';

// 範圍：西到館前路、東到新生南路、北到八德路、南到濟南路南側
const BBOX = '25.0395,121.5125,25.0495,121.5350';
const OVERPASS_URL = 'https://overpass-api.de/api/interpreter';

const query = `[out:json][timeout:60];
(
  nwr["amenity"~"^(restaurant|cafe|fast_food|food_court|ice_cream)$"]["name"](${BBOX});
  nwr["shop"~"^(bakery|pastry|confectionery|beverages|tea|coffee|deli)$"]["name"](${BBOX});
);
out center tags;`;

interface OsmElement {
  type: 'node' | 'way' | 'relation';
  id: number;
  lat?: number;
  lon?: number;
  center?: { lat: number; lon: number };
  tags: Record<string, string>;
}

const has = (v: string | undefined, ...words: string[]) => !!v && words.some((w) => v.split(';').includes(w));

function toTypes(t: Record<string, string>): ShopType[] {
  const cuisine = t.cuisine;
  const types: ShopType[] = [];
  const add = (x: ShopType) => !types.includes(x) && types.push(x);

  if (has(cuisine, 'breakfast')) add('breakfast');
  if (t.shop === 'beverages' || t.shop === 'tea' || has(cuisine, 'bubble_tea', 'juice', 'tea')) add('drink');
  if (t.amenity === 'cafe' || t.shop === 'coffee' || has(cuisine, 'coffee_shop')) add('cafe');
  if (['bakery', 'pastry', 'confectionery'].includes(t.shop) || t.amenity === 'ice_cream' || has(cuisine, 'cake', 'dessert', 'ice_cream', 'donut', 'waffle', 'crepe', 'shaved_ice'))
    add('dessert');
  if (t.amenity === 'fast_food') {
    // 台灣許多小吃店在 OSM 被標成 fast_food；有連鎖品牌或漢堡炸雞類才算速食
    if (t.brand || has(cuisine, 'burger', 'chicken', 'fried_chicken', 'pizza', 'sandwich', 'hot_dog')) add('fastfood');
    else add('snack');
  }
  if (t.shop === 'deli') add('snack');
  if (t.amenity === 'restaurant' || t.amenity === 'food_court') add('meal');
  if (!types.length) add('meal');
  return types;
}

function toTags(t: Record<string, string>): ShopTag[] {
  const tags = new Set<ShopTag>();
  const yes = (k: string) => ['yes', 'only'].includes(t[k] ?? '');
  const mobileKeys = Object.keys(t).filter((k) => /^payment:(line_pay|jko_?pay|apple_pay|google_pay|pi_wallet|taiwan_pay|app)$/.test(k) && yes(k));

  if (t['payment:cash'] === 'only' || (yes('payment:cash') && t['payment:credit_cards'] === 'no' && !mobileKeys.length))
    tags.add('cash-only');
  else {
    if (yes('payment:credit_cards') || yes('payment:visa') || yes('payment:mastercard')) tags.add('credit-card');
    if (mobileKeys.length) tags.add('mobile-payment');
  }
  if (t.takeaway === 'only') tags.add('takeout-only');
  else if (t.indoor_seating === 'yes') tags.add('dine-in');
  if (['wlan', 'wifi', 'yes'].includes(t.internet_access ?? '')) tags.add('wifi');
  if (yes('diet:vegetarian') || yes('diet:vegan')) tags.add('vegetarian-friendly');
  if (['yes', 'recommended', 'required'].includes(t.reservation ?? '')) tags.add('reservation');
  return [...tags];
}

function toAddress(t: Record<string, string>): string {
  const street = t['addr:street'] ?? t['addr:place'];
  if (!street) return t['addr:full'] ?? '';
  const no = t['addr:housenumber'] ? t['addr:housenumber'].replace(/號?$/, '號') : '';
  const city = t['addr:city'] ?? '臺北市';
  return `${city}${t['addr:district'] ?? ''}${street}${no}${t['addr:floor'] ? `${t['addr:floor']}樓` : ''}`;
}

const slugify = (s: string) =>
  s.normalize('NFKD').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40);

async function main() {
  console.log('向 Overpass API 查詢…');
  const res = await fetch(OVERPASS_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'User-Agent': 'ntub-food-map (student project)' },
    body: new URLSearchParams({ data: query }),
  });
  if (!res.ok) throw new Error(`Overpass 回應 ${res.status}，請稍後再試`);
  const elements: OsmElement[] = (await res.json()).elements;

  // 同名同分店且距離 40 公尺內視為重複（例如同一間店同時有點與建物輪廓），保留標籤較多的
  const kept: OsmElement[] = [];
  for (const el of [...elements].sort((a, b) => Object.keys(b.tags).length - Object.keys(a.tags).length)) {
    const p = el.center ?? { lat: el.lat!, lon: el.lon! };
    const dup = kept.some((k) => {
      const q = k.center ?? { lat: k.lat!, lon: k.lon! };
      return (
        k.tags.name === el.tags.name &&
        (k.tags.branch ?? '') === (el.tags.branch ?? '') &&
        distanceMeters({ lat: p.lat, lng: p.lon }, { lat: q.lat, lng: q.lon }) < 40
      );
    });
    if (!dup) kept.push(el);
  }

  const usedIds = new Set<string>();
  const rows: SheetRow[] = kept.map((el) => {
    const t = el.tags;
    const location = { lat: el.center?.lat ?? el.lat!, lng: el.center?.lon ?? el.lon! };
    const weekly = t.opening_hours ? osmToWeekly(t.opening_hours) : null;
    const walk = estimateWalk(location);

    let id = slugify(t['name:en'] ?? t['brand:en'] ?? '') || `osm-${el.type[0]}${el.id}`;
    if (t.branch && !id.startsWith('osm-')) id = `${id}-${slugify(t['branch:en'] ?? '') || el.id}`;
    while (usedIds.has(id)) id = `${id}-${el.id}`;
    usedIds.add(id);

    const address = toAddress(t);
    const todo = [
      '價位',
      '描述',
      ...(address ? [] : ['地址']),
      ...(weekly ? ['營業時間（確認）'] : ['營業時間']),
      '是否仍在營業',
    ];
    const query = encodeURIComponent(`${t.name}${t.branch ?? ''} ${location.lat.toFixed(5)},${location.lng.toFixed(5)}`);

    const row = Object.fromEntries(SHEET_COLUMNS.map((c) => [c, ''])) as SheetRow;
    Object.assign(row, {
      todo: todo.join('、'),
      check_url: `https://www.google.com/maps/search/?api=1&query=${query}`,
      id,
      name: t.name,
      branch: t.branch ?? '',
      types: toTypes(t).join(','),
      zone: nearestZone(location),
      lat: location.lat.toFixed(6),
      lng: location.lng.toFixed(6),
      address,
      tags: toTags(t).join(','),
      hours: weekly ? formatHoursShorthand(weekly) : '',
      // OSM 的營業時間未經團隊確認，一律標為 estimated
      hoursStatus: weekly ? 'estimated' : 'unknown',
      status: 'active',
      osm_hours: t.opening_hours ?? '',
      osm_cuisine: t.cuisine ?? '',
      osm_url: `https://www.openstreetmap.org/${el.type}/${el.id}`,
      walk_m: String(walk.walkMeters),
    });
    return row;
  });

  rows.sort((a, b) => a.zone.localeCompare(b.zone) || Number(a.walk_m) - Number(b.walk_m));

  const out = resolve(import.meta.dirname, '..', 'data', 'osm-candidates.csv');
  // 加 BOM，Excel 開啟時中文才不會亂碼；Google 試算表也能正常匯入
  writeFileSync(out, '﻿' + Papa.unparse({ fields: [...SHEET_COLUMNS], data: rows }));

  const count = (f: (r: SheetRow) => boolean) => rows.filter(f).length;
  console.log(`✓ 已寫入 ${out}`);
  console.log(`  共 ${rows.length} 間（原始 ${elements.length} 筆，去除重複 ${elements.length - rows.length} 筆）`);
  console.log(`  有地址 ${count((r) => !!r.address)}、有營業時間 ${count((r) => !!r.hours)}、營業時間需人工判讀 ${count((r) => !!r.osm_hours && !r.hours)}、有標籤 ${count((r) => !!r.tags)}`);
  for (const z of ['A', 'B', 'C', 'D', 'E']) console.log(`  ${z} 區 ${count((r) => r.zone === z)} 間`);
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
