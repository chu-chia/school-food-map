// 驗證 public/data 的資料（開發文件 §9.5）。npm run validate:data 與建置（vite.config.ts）共用這一份規則；
// 瀏覽器端不再用 zod 驗證，資料不合格就無法建置
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { PICKS } from '../../src/content/picks';
import { campusSchema, datasetSchema, landmarksSchema, zonesSchema } from '../../src/data/schema';
import { pointInPolygon } from '../../src/domain/geo';

export interface ValidationResult {
  /** 檔名 → 錯誤訊息；有任何錯誤就不能建置 */
  errors: { file: string; messages: string[] }[];
  /** 只提醒、不擋建置 */
  warnings: string[];
  /** 通過時的摘要 */
  summary: string[];
}

type Issue = { path: PropertyKey[]; message: string };
const format = (issues: Issue[]) => issues.map((i) => `${i.path.join('.') || '(root)'}：${i.message}`);

export function validateData(dataDir: string, today = new Date().toISOString().slice(0, 10)): ValidationResult {
  const result: ValidationResult = { errors: [], warnings: [], summary: [] };
  const read = (file: string) => JSON.parse(readFileSync(resolve(dataDir, file), 'utf8'));
  const fail = (file: string, issues: Issue[]) => result.errors.push({ file, messages: format(issues) });

  const shops = datasetSchema.safeParse(read('shops.json'));
  if (!shops.success) fail('shops.json', shops.error.issues);
  else {
    const future = shops.data.shops
      .map((s, i) => ({ s, i }))
      .filter(({ s }) => !!s.updatedAt && s.updatedAt > today)
      .map(({ s, i }) => ({ path: ['shops', i, 'updatedAt'], message: `${s.id} 的確認日期晚於今天` }));
    if (future.length) fail('shops.json', future);
    else result.summary.push(`shops.json（${shops.data.shops.length} 間）`);

    // 學長精選的 id 必須對應到店家，避免店家改名或刪除後精選悄悄消失
    const ids = new Set(shops.data.shops.map((s) => s.id));
    const seen = new Set<string>();
    const pickIssues = PICKS.flatMap((p, i) => {
      const issues: Issue[] = [];
      if (!ids.has(p.id)) issues.push({ path: ['PICKS', i, 'id'], message: `找不到店家 ${p.id}` });
      if (seen.has(p.id)) issues.push({ path: ['PICKS', i, 'id'], message: `${p.id} 重複` });
      seen.add(p.id);
      return issues;
    });
    if (pickIssues.length) fail('src/content/picks.ts', pickIssues);
    else result.summary.push(`學長精選（${PICKS.length} 間）`);

    // 店家座標應落在所屬區域的範圍內；不一致只警告
    if (existsSync(resolve(dataDir, 'zones.geojson'))) {
      const zones = zonesSchema.safeParse(read('zones.geojson'));
      if (!zones.success) fail('zones.geojson', zones.error.issues);
      else {
        const off = shops.data.shops.filter((s) => {
          const zone = zones.data.features.find((f) => f.properties.id === s.zone);
          return zone && !pointInPolygon(s.location, zone.geometry as GeoJSON.Polygon);
        });
        if (off.length) {
          result.warnings.push(`${off.length} 間店家不在所屬區域的範圍內（只是提醒，不影響建置）：`);
          for (const s of off.slice(0, 20)) result.warnings.push(`  - ${s.name}（${s.id}）標為 ${s.zone} 區`);
        }
      }
    }
  }

  const landmarks = landmarksSchema.safeParse(read('landmarks.json'));
  if (!landmarks.success) fail('landmarks.json', landmarks.error.issues);
  else result.summary.push(`landmarks.json（${landmarks.data.length} 個）`);

  // 校區輪廓是選用的：沒有檔案時地圖不畫底色
  if (existsSync(resolve(dataDir, 'campus.geojson'))) {
    const campus = campusSchema.safeParse(read('campus.geojson'));
    if (!campus.success) fail('campus.geojson', campus.error.issues);
  }
  return result;
}
