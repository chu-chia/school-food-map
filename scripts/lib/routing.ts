import { distanceMeters } from '../../src/domain/geo';
import type { LatLng } from '../../src/domain/types';

// 簡易步行路網：節點是 OSM 道路節點，邊是道路線段，權重為公尺

export interface Graph {
  coords: Map<number, LatLng>;
  edges: Map<number, { to: number; w: number }[]>;
}

export interface EdgeSnap {
  a: number;
  b: number;
  point: LatLng;
  /** 查詢點到路段投影點的直線距離 */
  meters: number;
  /** 沿路段從投影點走到兩端的加權距離 */
  toA: number;
  toB: number;
  t: number;
  edgeKey: string;
}

export function buildGraph(nodes: Map<number, LatLng>, ways: { nodes: number[]; factor?: number }[]): Graph {
  const edges: Graph['edges'] = new Map();
  const link = (a: number, b: number, w: number) => {
    let list = edges.get(a);
    if (!list) edges.set(a, (list = []));
    list.push({ to: b, w });
  };
  for (const way of ways) {
    for (let i = 1; i < way.nodes.length; i++) {
      const a = nodes.get(way.nodes[i - 1]);
      const b = nodes.get(way.nodes[i]);
      if (!a || !b) continue;
      const w = distanceMeters(a, b) * (way.factor ?? 1);
      link(way.nodes[i - 1], way.nodes[i], w);
      link(way.nodes[i], way.nodes[i - 1], w);
    }
  }
  const coords = new Map([...edges.keys()].map((id) => [id, nodes.get(id)!]));
  return { coords, edges };
}

/** 單一起點的 Dijkstra：一次算出到所有節點的最短距離與前一個節點 */
export function shortestPaths(graph: Graph, source: number) {
  const dist = new Map<number, number>([[source, 0]]);
  const prev = new Map<number, number>();
  // 二元堆積：[距離, 節點]
  const heap: [number, number][] = [[0, source]];
  const push = (item: [number, number]) => {
    heap.push(item);
    for (let i = heap.length - 1; i > 0; ) {
      const p = (i - 1) >> 1;
      if (heap[p][0] <= heap[i][0]) break;
      [heap[p], heap[i]] = [heap[i], heap[p]];
      i = p;
    }
  };
  const pop = () => {
    const top = heap[0];
    const last = heap.pop()!;
    if (heap.length) {
      heap[0] = last;
      for (let i = 0; ; ) {
        const l = 2 * i + 1;
        const r = l + 1;
        let m = i;
        if (l < heap.length && heap[l][0] < heap[m][0]) m = l;
        if (r < heap.length && heap[r][0] < heap[m][0]) m = r;
        if (m === i) break;
        [heap[m], heap[i]] = [heap[i], heap[m]];
        i = m;
      }
    }
    return top;
  };

  while (heap.length) {
    const [d, u] = pop();
    if (d > (dist.get(u) ?? Infinity)) continue;
    for (const { to, w } of graph.edges.get(u) ?? []) {
      const nd = d + w;
      if (nd < (dist.get(to) ?? Infinity)) {
        dist.set(to, nd);
        prev.set(to, u);
        push([nd, to]);
      }
    }
  }
  return { dist, prev };
}

export function pathTo(prev: Map<number, number>, source: number, target: number): number[] {
  const path = [target];
  for (let n = target; n !== source; ) {
    const p = prev.get(n);
    if (p === undefined) return [];
    path.push(p);
    n = p;
  }
  return path.reverse();
}

/** 以約 100 公尺的格子加速「最近節點」查詢 */
export function nearestNodeIndex(coords: Map<number, LatLng>, candidates: Iterable<number>) {
  const CELL = 0.001;
  const grid = new Map<string, number[]>();
  const key = (lat: number, lng: number) => `${Math.floor(lat / CELL)}:${Math.floor(lng / CELL)}`;
  for (const id of candidates) {
    const c = coords.get(id)!;
    const k = key(c.lat, c.lng);
    const cell = grid.get(k);
    if (cell) cell.push(id);
    else grid.set(k, [id]);
  }
  return (p: LatLng, maxRings = 3): { id: number; meters: number } | null => {
    const cy = Math.floor(p.lat / CELL);
    const cx = Math.floor(p.lng / CELL);
    let best: { id: number; meters: number } | null = null;
    for (let dy = -maxRings; dy <= maxRings; dy++) {
      for (let dx = -maxRings; dx <= maxRings; dx++) {
        for (const id of grid.get(`${cy + dy}:${cx + dx}`) ?? []) {
          const m = distanceMeters(p, coords.get(id)!);
          if (!best || m < best.meters) best = { id, meters: m };
        }
      }
    }
    return best;
  };
}

/**
 * 找最近道路「線段」而非節點。道路節點可能相隔很遠，只吸附節點會先走到
 * 線段端點再折返，產生肉眼可見的繞路。
 */
export function nearestEdgeIndex(graph: Graph, usable?: ReadonlySet<number>) {
  const segments: { a: number; b: number; w: number; pa: LatLng; pb: LatLng; edgeKey: string }[] = [];
  for (const [a, edges] of graph.edges) {
    if (usable && !usable.has(a)) continue;
    for (const { to: b, w } of edges) {
      if (a >= b || (usable && !usable.has(b))) continue;
      segments.push({ a, b, w, pa: graph.coords.get(a)!, pb: graph.coords.get(b)!, edgeKey: `${a}:${b}` });
    }
  }

  return (p: LatLng): EdgeSnap | null => {
    const cos = Math.cos((p.lat * Math.PI) / 180);
    const xScale = 111_320 * cos;
    const yScale = 110_540;
    let best: EdgeSnap | null = null;
    for (const s of segments) {
      const ax = (s.pa.lng - p.lng) * xScale;
      const ay = (s.pa.lat - p.lat) * yScale;
      const bx = (s.pb.lng - p.lng) * xScale;
      const by = (s.pb.lat - p.lat) * yScale;
      const dx = bx - ax;
      const dy = by - ay;
      const len2 = dx * dx + dy * dy;
      const t = len2 ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / len2)) : 0;
      const x = ax + t * dx;
      const y = ay + t * dy;
      const meters = Math.hypot(x, y);
      if (!best || meters < best.meters) {
        best = {
          a: s.a,
          b: s.b,
          point: { lat: s.pa.lat + (s.pb.lat - s.pa.lat) * t, lng: s.pa.lng + (s.pb.lng - s.pa.lng) * t },
          meters,
          toA: s.w * t,
          toB: s.w * (1 - t),
          t,
          edgeKey: s.edgeKey,
        };
      }
    }
    return best;
  };
}

/** Douglas–Peucker 簡化折線，tolerance 單位為公尺（以近似平面計算，範圍小時誤差可忽略） */
export function simplify(points: LatLng[], toleranceMeters: number): LatLng[] {
  if (points.length <= 2) return points;
  const toXY = (p: LatLng) => ({ x: p.lng * 101_000, y: p.lat * 111_000 }); // 台北緯度附近每度約多少公尺
  const xy = points.map(toXY);
  const keep = new Array(points.length).fill(false);
  keep[0] = keep[points.length - 1] = true;
  const stack: [number, number][] = [[0, points.length - 1]];
  while (stack.length) {
    const [s, e] = stack.pop()!;
    const [a, b] = [xy[s], xy[e]];
    const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    let maxD = 0;
    let idx = -1;
    for (let i = s + 1; i < e; i++) {
      const d = Math.abs((b.x - a.x) * (a.y - xy[i].y) - (a.x - xy[i].x) * (b.y - a.y)) / len;
      if (d > maxD) [maxD, idx] = [d, i];
    }
    if (maxD > toleranceMeters && idx > 0) {
      keep[idx] = true;
      stack.push([s, idx], [idx, e]);
    }
  }
  return points.filter((_, i) => keep[i]);
}
