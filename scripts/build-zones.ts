// 產生 public/data/zones.geojson（A–E 區域範圍）與 public/data/campus.geojson（北商校區輪廓）
// 區域：依各區中心點劃分（與候選清單自動分區的規則相同）。想依街道微調邊界時，
// 可以直接在 https://geojson.io 編輯 zones.geojson，之後就不要再重跑這支腳本。
// 用法：npm run zones:build
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { pointInPolygon } from '../src/domain/geo';
import { zoneLabels } from '../src/domain/labels';
import { ZONE_IDS, type ShopDataset, type ZoneId } from '../src/domain/types';
import { voronoiCells } from './lib/voronoi';
import { ZONE_CENTERS } from './lib/zones';

const ROOT = resolve(import.meta.dirname, '..');
const CACHE = resolve(ROOT, 'data/cache/campus.json');
const CAMPUS_RELATION = 4638736; // 國立臺北商業大學

// 比候選清單的查詢範圍外擴約 50 公尺：以建物輪廓中心為座標的店家可能略超出查詢範圍
const BBOX = { south: 25.039, west: 121.512, north: 25.05, east: 121.5355 };

// 文字見開發文件 §2.2
const ZONE_INFO: Record<ZoneId, { description: string; walkText: string }> = {
  A: { description: '濟南路、青島東路、紹興南街、林森南路', walkText: '約 1–5 分' },
  B: { description: '善導寺站、忠孝東路一段、華山市場', walkText: '約 3–6 分' },
  C: { description: '華山 1914、八德路、林森北路巷弄', walkText: '約 8–12 分' },
  D: { description: '光華商場、新生南路、八德路巷弄', walkText: '約 12–15 分' },
  E: { description: '館前路、南陽街、微風北車', walkText: '約 15–20 分' },
};

const ring = (points: { lat: number; lng: number }[]) => {
  const coords = points.map((p) => [+p.lng.toFixed(6), +p.lat.toFixed(6)]);
  return [...coords, coords[0]];
};

async function campusOutline(): Promise<GeoJSON.Polygon> {
  let data: { elements: { members: { role: string; geometry?: { lat: number; lon: number }[] }[] }[] };
  if (existsSync(CACHE)) data = JSON.parse(readFileSync(CACHE, 'utf8'));
  else {
    let text = '';
    for (let attempt = 1; ; attempt++) {
      const res = await fetch('https://overpass-api.de/api/interpreter', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'User-Agent': 'ntub-food-map (student project)' },
        body: new URLSearchParams({ data: `[out:json][timeout:30];rel(${CAMPUS_RELATION});out geom;` }),
      });
      if (res.ok) {
        text = await res.text();
        break;
      }
      if (attempt === 3) throw new Error(`Overpass 回應 ${res.status}，請稍後再試`);
      console.log(`  Overpass 回應 ${res.status}，10 秒後重試`);
      await new Promise((r) => setTimeout(r, 10_000));
    }
    mkdirSync(resolve(CACHE, '..'), { recursive: true });
    writeFileSync(CACHE, text);
    data = JSON.parse(text);
  }
  const outer = data.elements[0].members.find((m) => m.role === 'outer' && m.geometry);
  if (!outer?.geometry) throw new Error('找不到校區外框');
  return { type: 'Polygon', coordinates: [outer.geometry.map((g) => [g.lon, g.lat])] };
}

async function main() {
  const cells = voronoiCells(ZONE_IDS.map((z) => ZONE_CENTERS[z]), BBOX);
  const zones: GeoJSON.FeatureCollection<GeoJSON.Polygon> = {
    type: 'FeatureCollection',
    features: ZONE_IDS.map((id, i) => ({
      type: 'Feature',
      properties: {
        id,
        name: zoneLabels[id],
        ...ZONE_INFO[id],
        labelLat: ZONE_CENTERS[id].lat,
        labelLng: ZONE_CENTERS[id].lng,
      },
      geometry: { type: 'Polygon', coordinates: [ring(cells[i])] },
    })),
  };
  writeFileSync(resolve(ROOT, 'public/data/zones.geojson'), JSON.stringify(zones, null, 2) + '\n');

  const campus = await campusOutline();
  writeFileSync(
    resolve(ROOT, 'public/data/campus.geojson'),
    JSON.stringify({ type: 'Feature', properties: { name: '國立臺北商業大學', source: `OSM relation ${CAMPUS_RELATION}` }, geometry: campus }) + '\n',
  );

  // 檢查店家標記的區域與所在範圍是否一致
  const { shops }: ShopDataset = JSON.parse(readFileSync(resolve(ROOT, 'public/data/shops.json'), 'utf8'));
  const mismatched = shops.filter((s) => {
    const zone = zones.features.find((f) => pointInPolygon(s.location, f.geometry));
    return zone?.properties!.id !== s.zone; // 不在任何區域內也算不一致
  });
  console.log('✓ 已產生 zones.geojson（5 區）與 campus.geojson');
  console.log(`  ${shops.length - mismatched.length}/${shops.length} 間店家的 zone 與所在範圍一致`);
  for (const s of mismatched.slice(0, 10)) console.log(`  - ${s.name}（${s.id}）標為 ${s.zone} 區`);
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
