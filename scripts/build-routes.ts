// 預先計算「北商正門 → 每間店」的步行路線（開發文件 §9.4）
// 以 OpenStreetMap 道路資料在本機計算最短路徑，不需要任何 API 金鑰
// 產出：public/data/routes/{id}.geojson，並回寫 shops.json 的 walkMinutes / walkMeters
// 用法：npm run routes:build [-- --refresh]（--refresh 重新下載路網，否則使用 data/cache 的快取）
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

import type { LatLng, ShopDataset } from '../src/domain/types';
import { buildGraph, nearestEdgeIndex, pathTo, shortestPaths, simplify } from './lib/routing';
import { CAMPUS_GATE } from './lib/zones';

const ROOT = resolve(import.meta.dirname, '..');
const SHOPS = resolve(ROOT, 'public/data/shops.json');
const ROUTES_DIR = resolve(ROOT, 'public/data/routes');
const CACHE = resolve(ROOT, 'data/cache/walk-network.json');
const WALK_M_PER_MIN = 75; // 約時速 4.5 公里
const MAX_SNAP_METERS = 120; // 店家離最近道路超過這個距離就不畫路線

// 比店家範圍再外擴一些，避免邊緣店家的路線被切斷
const BBOX = '25.0370,121.5100,25.0520,121.5380';
const WALKABLE = 'footway|pedestrian|path|steps|living_street|residential|service|unclassified|tertiary|tertiary_link|secondary|secondary_link|primary|primary_link|corridor|track';
const QUERY = `[out:json][timeout:120];
way["highway"~"^(${WALKABLE})$"]["foot"!~"^(no|private)$"]["access"!~"^(no|private)$"](${BBOX});
out body;
>;
out skel qt;`;

interface OsmResponse {
  elements: ({ type: 'node'; id: number; lat: number; lon: number } | { type: 'way'; id: number; nodes: number[]; tags: Record<string, string> })[];
}

async function loadNetwork(refresh: boolean): Promise<OsmResponse> {
  if (!refresh && existsSync(CACHE)) {
    console.log('使用快取的路網（加 --refresh 可重新下載）');
    return JSON.parse(readFileSync(CACHE, 'utf8'));
  }
  console.log('從 Overpass 下載步行路網…');
  for (let attempt = 1; attempt <= 3; attempt++) {
    const res = await fetch('https://overpass-api.de/api/interpreter', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'User-Agent': 'ntub-food-map (student project)' },
      body: new URLSearchParams({ data: QUERY }),
    });
    if (res.ok) {
      const text = await res.text();
      mkdirSync(resolve(CACHE, '..'), { recursive: true });
      writeFileSync(CACHE, text);
      return JSON.parse(text);
    }
    console.log(`  Overpass 回應 ${res.status}，${attempt < 3 ? '10 秒後重試' : '放棄'}`);
    if (attempt < 3) await new Promise((r) => setTimeout(r, 10_000));
  }
  throw new Error('無法下載路網，請稍後再試');
}

const round6 = (n: number) => Math.round(n * 1e6) / 1e6;

async function main() {
  const osm = await loadNetwork(process.argv.includes('--refresh'));
  const nodes = new Map<number, LatLng>();
  const ways: { nodes: number[]; factor?: number }[] = [];
  for (const el of osm.elements) {
    if (el.type === 'node') nodes.set(el.id, { lat: el.lat, lng: el.lon });
    // 樓梯走起來比較慢，距離加權 1.3 倍
    else ways.push({ nodes: el.nodes, factor: el.tags.highway === 'steps' ? 1.3 : 1 });
  }
  const graph = buildGraph(nodes, ways);
  console.log(`路網：${graph.coords.size} 個節點、${ways.length} 條道路`);

  // 起點投影到最近道路線段；虛擬節點接到線段兩端，避免被迫走到端點再折返
  const nearestAnyEdge = nearestEdgeIndex(graph);
  const start = nearestAnyEdge(CAMPUS_GATE);
  if (!start) throw new Error('正門附近找不到道路');
  const START = -1;
  const routeGraph = {
    coords: new Map(graph.coords).set(START, start.point),
    edges: new Map(graph.edges).set(START, [
      { to: start.a, w: start.toA },
      { to: start.b, w: start.toB },
    ]),
  };
  const { dist, prev } = shortestPaths(routeGraph, START);

  // 店家只接到「從正門走得到」的節點，避免接到大樓內孤立的車道
  const nearestReachable = nearestEdgeIndex(graph, new Set(dist.keys()));

  const dataset: ShopDataset = JSON.parse(readFileSync(SHOPS, 'utf8'));
  rmSync(ROUTES_DIR, { recursive: true, force: true });
  mkdirSync(ROUTES_DIR, { recursive: true });

  const skipped: string[] = [];
  for (const shop of dataset.shops) {
    const snap = nearestReachable(shop.location);
    if (!snap || snap.meters > MAX_SNAP_METERS) {
      skipped.push(`${shop.name}（${shop.id}）離最近道路 ${snap ? Math.round(snap.meters) : '?'} 公尺`);
      continue;
    }
    const viaA = (dist.get(snap.a) ?? Infinity) + snap.toA;
    const viaB = (dist.get(snap.b) ?? Infinity) + snap.toB;
    let networkMeters = Math.min(viaA, viaB);
    let path: LatLng[];

    // 起終點若落在同一條道路線段，直接沿線段走，不繞到任一端點
    if (snap.edgeKey === start.edgeKey && Math.abs(snap.t - start.t) * (start.toA + start.toB) < networkMeters) {
      networkMeters = Math.abs(snap.t - start.t) * (start.toA + start.toB);
      path = [start.point, snap.point];
    } else {
      const target = viaA <= viaB ? snap.a : snap.b;
      path = pathTo(prev, START, target).map((id) => routeGraph.coords.get(id)!);
      path.push(snap.point);
    }

    const line = simplify([CAMPUS_GATE, ...path, shop.location], 2);
    const meters = Math.round(start.meters + networkMeters + snap.meters);
    const minutes = Math.max(1, Math.round(meters / WALK_M_PER_MIN));

    shop.walkMeters = meters;
    shop.walkMinutes = minutes;
    writeFileSync(
      resolve(ROUTES_DIR, `${shop.id}.geojson`),
      JSON.stringify({
        type: 'Feature',
        properties: { shopId: shop.id, from: 'campus-gate', distanceMeters: meters, durationMinutes: minutes },
        geometry: { type: 'LineString', coordinates: line.map((p) => [round6(p.lng), round6(p.lat)]) },
      }),
    );
  }

  writeFileSync(SHOPS, JSON.stringify(dataset, null, 2) + '\n');
  const files = readdirSync(ROUTES_DIR).length;
  const mins = dataset.shops.map((s) => s.walkMinutes ?? 0).sort((a, b) => a - b);
  console.log(`✓ 產生 ${files} 條路線 → public/data/routes/，並更新 shops.json 的步行時間`);
  console.log(`  步行時間：最短 ${mins[0]} 分、中位數 ${mins[mins.length >> 1]} 分、最長 ${mins[mins.length - 1]} 分`);
  if (skipped.length) {
    console.log(`  ${skipped.length} 間離道路太遠，沒有產生路線（保留原本的估計值）：`);
    for (const s of skipped) console.log(`  - ${s}`);
  }
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
