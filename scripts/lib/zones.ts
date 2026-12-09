import { distanceMeters } from '../../src/domain/geo';
import type { LatLng, ZoneId } from '../../src/domain/types';

// 各區概略中心點；依最近的中心點自動分區，結果僅供參考，試算表中可手動修改
export const ZONE_CENTERS: Record<ZoneId, LatLng> = {
  A: { lat: 25.0424, lng: 121.5256 }, // 北商校門周邊
  B: { lat: 25.0446, lng: 121.5236 }, // 善導寺站、華山市場
  C: { lat: 25.0445, lng: 121.5295 }, // 華山 1914
  D: { lat: 25.0428, lng: 121.5328 }, // 忠孝新生站、光華商場
  E: { lat: 25.0462, lng: 121.5162 }, // 台北車站、館前路、南陽街
};

// 北商正門（濟南路一段 321 號），OSM node 9269162349；步行路線與距離都從這裡起算
export const CAMPUS_GATE: LatLng = { lat: 25.041766, lng: 121.525719 };

export function nearestZone(p: LatLng): ZoneId {
  let best: ZoneId = 'A';
  let bestDist = Infinity;
  for (const [zone, center] of Object.entries(ZONE_CENTERS) as [ZoneId, LatLng][]) {
    const d = distanceMeters(p, center);
    if (d < bestDist) [best, bestDist] = [zone, d];
  }
  return best;
}

/** 步行距離粗估：直線距離 × 1.3；步速每分鐘 75 公尺。正式版改用 §9.4 的路線預算 */
export function estimateWalk(p: LatLng) {
  const meters = Math.round(distanceMeters(CAMPUS_GATE, p) * 1.3);
  return { walkMeters: meters, walkMinutes: Math.max(1, Math.round(meters / 75)) };
}
