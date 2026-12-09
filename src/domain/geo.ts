import type { Landmark, LatLng, Shop } from './types';

// Domain 用 { lat, lng }，GeoJSON 用 [lng, lat]，只在這裡轉換（開發文件 §7.1）

export function shopToFeature(shop: Shop): GeoJSON.Feature<GeoJSON.Point> {
  return {
    type: 'Feature',
    geometry: { type: 'Point', coordinates: [shop.location.lng, shop.location.lat] },
    properties: { id: shop.id, price: shop.price, name: shop.name, type: shop.types[0] },
  };
}

export function landmarkToFeature(landmark: Landmark): GeoJSON.Feature<GeoJSON.Point> {
  return {
    type: 'Feature',
    geometry: { type: 'Point', coordinates: [landmark.location.lng, landmark.location.lat] },
    properties: { id: landmark.id, name: landmark.name, kind: landmark.kind },
  };
}

export function toFeatureCollection<T>(items: T[], toFeature: (item: T) => GeoJSON.Feature<GeoJSON.Point>) {
  return { type: 'FeatureCollection', features: items.map(toFeature) } as GeoJSON.FeatureCollection<GeoJSON.Point>;
}

/** 點是否在多邊形內（射線法；只看外框，不處理內洞） */
export function pointInPolygon(p: LatLng, polygon: GeoJSON.Polygon): boolean {
  const ring = polygon.coordinates[0];
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    if (yi > p.lat !== yj > p.lat && p.lng < ((xj - xi) * (p.lat - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

const EARTH_RADIUS = 6_371_000;
const rad = (deg: number) => (deg * Math.PI) / 180;

/** 兩點直線距離（公尺，haversine） */
export function distanceMeters(a: LatLng, b: LatLng): number {
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS * Math.asin(Math.sqrt(h));
}
