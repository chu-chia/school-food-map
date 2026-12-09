import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

import { afterEach, describe, expect, it } from 'vitest';

import { validateData } from '../../scripts/lib/validate';
import { parseDataset } from '../../src/data/schema';
import type { Weekday } from '../../src/domain/types';

// 瀏覽器端不再用 zod 驗證，改由建置時擋下不合格的資料（vite.config.ts 的 validate-data）

const DATA = resolve(import.meta.dirname, '../../public/data');
let dir: string | undefined;
afterEach(() => {
  if (dir) rmSync(dir, { recursive: true, force: true });
  dir = undefined;
});

/** 複製一份資料，改壞 shops.json 後驗證 */
function withShops(edit: (data: { shops: Record<string, unknown>[] }) => void) {
  dir = mkdtempSync(join(tmpdir(), 'food-map-'));
  cpSync(DATA, dir, { recursive: true, filter: (src) => !src.includes('/routes') });
  const file = join(dir, 'shops.json');
  const data = JSON.parse(readFileSync(file, 'utf8'));
  edit(data);
  writeFileSync(file, JSON.stringify(data));
  return validateData(dir, '2026-12-09');
}

describe('validateData', () => {
  it('目前的資料通過', () => {
    expect(validateData(DATA, '2026-12-09').errors).toEqual([]);
  });

  it('價位代碼錯誤、id 重複、互斥標籤都會被擋下', () => {
    expect(withShops((d) => (d.shops[0].price = 'x')).errors.map((e) => e.file)).toEqual(['shops.json']);
    expect(withShops((d) => (d.shops[1].id = d.shops[0].id)).errors[0].messages.join()).toContain('id 重複');
    expect(withShops((d) => (d.shops[0].tags = ['dine-in', 'takeout-only'])).errors[0].messages.join()).toContain('不可並存');
  });

  it('確認日期晚於今天會被擋下', () => {
    expect(withShops((d) => (d.shops[0].updatedAt = '2026-12-10')).errors[0].messages.join()).toContain('晚於今天');
  });
});

describe('瀏覽器直接使用原始 JSON 與經過 zod 解析的結果等價', () => {
  it('每間店的每個欄位、每一天的營業時段都相同', () => {
    const raw = JSON.parse(readFileSync(join(DATA, 'shops.json'), 'utf8'));
    const parsed = parseDataset(raw);
    expect(parsed.shops.length).toBe(raw.shops.length);
    parsed.shops.forEach((shop, i) => {
      const r = raw.shops[i];
      const { hours, ...rest } = shop;
      const { hours: rawHours, ...rawRest } = r;
      expect(rawRest).toEqual(rest);
      const { weekly, ...hoursRest } = hours;
      const { weekly: rawWeekly, ...rawHoursRest } = rawHours;
      expect(rawHoursRest).toEqual(hoursRest);
      // 用數字索引讀取（程式裡的用法），字串 key 與數字 key 結果一樣
      for (let d = 0; d < 7; d++) expect(rawWeekly[d as Weekday]).toEqual(weekly[d as Weekday]);
      expect(Object.values(rawWeekly)).toEqual(Object.values(weekly));
    });
  });
});
