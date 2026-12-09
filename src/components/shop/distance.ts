import { distanceMeters } from '../../domain/geo';
import type { LatLng } from '../../domain/types';

/** 「距離你 350 公尺」「距離你 1.2 公里」 */
export function formatDistanceFrom(from: LatLng | null, to: LatLng): string | null {
  if (!from) return null;
  const m = distanceMeters(from, to);
  return m < 1000 ? `距離你 ${Math.round(m / 10) * 10} 公尺` : `距離你 ${(m / 1000).toFixed(1)} 公里`;
}
