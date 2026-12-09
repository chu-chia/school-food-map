// 驗證 public/data 的資料格式（開發文件 §9.5），CI 中執行；任何錯誤都讓程序以非 0 結束
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { PICKS } from '../src/content/picks';
import { datasetSchema, landmarksSchema } from '../src/data/schema';
import { pointInPolygon } from '../src/domain/geo';

const root = resolve(import.meta.dirname, '..', 'public', 'data');
const today = new Date().toISOString().slice(0, 10);
let failed = false;

function report(file: string, issues: { path: PropertyKey[]; message: string }[]) {
  failed = true;
  console.error(`✗ ${file}`);
  for (const issue of issues) console.error(`  - ${issue.path.join('.') || '(root)'}：${issue.message}`);
}

const shopsRaw = JSON.parse(readFileSync(resolve(root, 'shops.json'), 'utf8'));
const shops = datasetSchema.safeParse(shopsRaw);
if (!shops.success) report('shops.json', shops.error.issues);
else {
  const future = shops.data.shops
    .map((s, i) => ({ s, i }))
    .filter(({ s }) => !!s.updatedAt && s.updatedAt > today)
    .map(({ s, i }) => ({ path: ['shops', i, 'updatedAt'], message: `${s.id} 的確認日期晚於今天` }));
  if (future.length) report('shops.json', future);
  else console.log(`✓ shops.json（${shops.data.shops.length} 間）`);

  // 學長精選的 id 必須對應到店家，避免店家改名或刪除後精選悄悄消失
  const ids = new Set(shops.data.shops.map((s) => s.id));
  const seen = new Set<string>();
  const pickIssues = PICKS.flatMap((p, i) => {
    const issues = [];
    if (!ids.has(p.id)) issues.push({ path: ['PICKS', i, 'id'], message: `找不到店家 ${p.id}` });
    if (seen.has(p.id)) issues.push({ path: ['PICKS', i, 'id'], message: `${p.id} 重複` });
    seen.add(p.id);
    return issues;
  });
  if (pickIssues.length) report('src/content/picks.ts', pickIssues);
  else console.log(`✓ 學長精選（${PICKS.length} 間）`);

  // 店家座標應落在所屬區域的範圍內；不一致只警告（開發文件 §9.5）
  const zonesFile = resolve(root, 'zones.geojson');
  if (existsSync(zonesFile)) {
    const zones: GeoJSON.FeatureCollection<GeoJSON.Polygon> = JSON.parse(readFileSync(zonesFile, 'utf8'));
    const off = shops.data.shops.filter((s) => {
      const zone = zones.features.find((f) => f.properties?.id === s.zone);
      return zone && !pointInPolygon(s.location, zone.geometry);
    });
    if (off.length) {
      console.warn(`⚠ ${off.length} 間店家不在所屬區域的範圍內（只是提醒，不影響建置）：`);
      for (const s of off.slice(0, 20)) console.warn(`  - ${s.name}（${s.id}）標為 ${s.zone} 區`);
    }
  }
}

const landmarks = landmarksSchema.safeParse(JSON.parse(readFileSync(resolve(root, 'landmarks.json'), 'utf8')));
if (!landmarks.success) report('landmarks.json', landmarks.error.issues);
else console.log(`✓ landmarks.json（${landmarks.data.length} 個）`);

process.exit(failed ? 1 : 0);
