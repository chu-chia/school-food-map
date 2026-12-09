import type { LatLng } from '../../src/domain/types';

// 把矩形範圍依「離哪個中心點最近」切成互不重疊的區塊（沃羅諾伊圖）。
// 範圍小（約 2 公里），以經度 × cos(緯度) 近似成平面計算。

type XY = [number, number];

export function voronoiCells(centers: LatLng[], bbox: { south: number; west: number; north: number; east: number }): LatLng[][] {
  const k = Math.cos((((bbox.south + bbox.north) / 2) * Math.PI) / 180);
  // 以範圍中心為原點：直接用經緯度（約 121、25）做平方相減會吃掉精度，中心點很近時區塊會算成空的
  const lat0 = (bbox.south + bbox.north) / 2;
  const lng0 = (bbox.west + bbox.east) / 2;
  const toXY = (p: LatLng): XY => [(p.lng - lng0) * k, p.lat - lat0];
  const toLatLng = ([x, y]: XY): LatLng => ({ lat: y + lat0, lng: x / k + lng0 });
  const rect: XY[] = [
    toXY({ lat: bbox.south, lng: bbox.west }),
    toXY({ lat: bbox.south, lng: bbox.east }),
    toXY({ lat: bbox.north, lng: bbox.east }),
    toXY({ lat: bbox.north, lng: bbox.west }),
  ];
  const cs = centers.map(toXY);

  return cs.map((ci, i) => {
    let poly = rect;
    cs.forEach((cj, j) => {
      if (i === j) return;
      // 離 ci 比離 cj 近的半平面：a·p <= b
      const a: XY = [2 * (cj[0] - ci[0]), 2 * (cj[1] - ci[1])];
      const b = cj[0] ** 2 + cj[1] ** 2 - ci[0] ** 2 - ci[1] ** 2;
      poly = clip(poly, a, b);
    });
    return poly.map(toLatLng);
  });
}

/** Sutherland–Hodgman：以半平面 a·p <= b 裁切多邊形 */
function clip(poly: XY[], a: XY, b: number): XY[] {
  const inside = (p: XY) => a[0] * p[0] + a[1] * p[1] <= b + 1e-15;
  const out: XY[] = [];
  for (let i = 0; i < poly.length; i++) {
    const cur = poly[i];
    const prev = poly[(i + poly.length - 1) % poly.length];
    const curIn = inside(cur);
    const prevIn = inside(prev);
    if (curIn !== prevIn) {
      const t = (b - (a[0] * prev[0] + a[1] * prev[1])) / (a[0] * (cur[0] - prev[0]) + a[1] * (cur[1] - prev[1]));
      out.push([prev[0] + t * (cur[0] - prev[0]), prev[1] + t * (cur[1] - prev[1])]);
    }
    if (curIn) out.push(cur);
  }
  return out;
}
