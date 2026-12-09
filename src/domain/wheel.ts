import Papa from 'papaparse';

// 轉盤的純函式：挑候選、算旋轉角度、解析匯入的清單。
// 角度一律以「從正上方（指針位置）順時針」計算；第 i 格涵蓋 [i·arc, (i+1)·arc)

export interface WheelItem {
  key: string;
  label: string;
  /** 來自店家資料時有 shopId，可以連到地圖 */
  shopId?: string;
  /** 匯入的清單項目（例如 Google 地圖清單）有網址 */
  url?: string;
}

const mod = (n: number, m: number) => ((n % m) + m) % m;

/** 從候選池隨機挑 n 個（不重複）；池子不夠大就全部使用 */
export function pickCandidates<T>(pool: T[], n: number, rand: () => number = Math.random): T[] {
  const arr = [...pool];
  const count = Math.min(n, arr.length);
  for (let i = 0; i < count; i++) {
    const j = i + Math.floor(rand() * (arr.length - i));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr.slice(0, count);
}

/** 轉盤轉了 rotation 度（順時針）後，指針指到的是第幾格 */
export function indexAtPointer(rotation: number, count: number): number {
  const arc = 360 / count;
  return Math.floor(mod(-rotation, 360) / arc) % count;
}

/**
 * 先決定要抽中第 index 格，再算出要轉到的角度，保證指針指的就是結果。
 * 落點在該格中央附近（±35%），看起來不會每次都停在正中間。
 */
export function spinTarget(current: number, count: number, index: number, rand: () => number = Math.random, turns = 6): number {
  const arc = 360 / count;
  const offset = (index + 0.5 + (rand() - 0.5) * 0.7) * arc;
  const delta = mod(-offset - current, 360);
  return current + turns * 360 + delta;
}

const NAME_COLUMNS = ['標題', '名稱', '店名', 'name', 'title'];
const MAX_IMPORT = 500;
const URL_COLUMNS = ['網址', '連結', 'url', 'link'];

/**
 * 解析匯入的清單 CSV。支援 Google 地圖「已儲存的清單」匯出格式（標題, 筆記, 網址, …），
 * 也支援只有「名稱, 網址」兩欄的簡單格式。最多取 500 筆（轉盤每次只從中挑 2–12 格）。
 */
export function parseWheelCsv(text: string): WheelItem[] {
  const { data } = Papa.parse<string[]>(text.replace(/^﻿/, '').trim(), { skipEmptyLines: true });
  if (!data.length) return [];
  const header = data[0].map((h) => h.trim().toLowerCase());
  const find = (names: string[]) => header.findIndex((h) => names.includes(h));
  const hasHeader = find(NAME_COLUMNS) >= 0 || find(URL_COLUMNS) >= 0;
  const nameCol = hasHeader ? Math.max(find(NAME_COLUMNS), 0) : 0;
  const urlCol = hasHeader ? find(URL_COLUMNS) : 1;

  const items: WheelItem[] = [];
  for (const row of hasHeader ? data.slice(1) : data) {
    const label = (row[nameCol] ?? '').trim();
    if (!label) continue;
    const url = (row[urlCol] ?? '').trim();
    items.push({ key: `csv-${items.length}`, label, url: /^https?:\/\//.test(url) ? url : undefined });
    if (items.length >= MAX_IMPORT) break;
  }
  return items;
}

/** 抽中後的小任務 */
export const MISSIONS = [
  '點一道菜單上沒點過的餐點',
  '拍一張美食照分享給朋友',
  '問店員最推薦的是哪一道',
  '找一位同學一起去吃',
  '吃完給這間店一句評語',
  '加點一杯沒喝過的飲料',
];
