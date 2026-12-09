import { describe, expect, it } from 'vitest';

import { distanceMeters, pointInPolygon } from '../../src/domain/geo';
import { voronoiCells } from '../../scripts/lib/voronoi';

const square: GeoJSON.Polygon = { type: 'Polygon', coordinates: [[[121.5, 25.0], [121.51, 25.0], [121.51, 25.01], [121.5, 25.01], [121.5, 25.0]]] };

describe('pointInPolygon', () => {
  it('判斷點在多邊形內外', () => {
    expect(pointInPolygon({ lat: 25.005, lng: 121.505 }, square)).toBe(true);
    expect(pointInPolygon({ lat: 25.02, lng: 121.505 }, square)).toBe(false);
    expect(pointInPolygon({ lat: 25.005, lng: 121.52 }, square)).toBe(false);
  });
});

describe('voronoiCells', () => {
  const bbox = { south: 25.0, west: 121.5, north: 25.01, east: 121.52 };
  const centers = [
    { lat: 25.005, lng: 121.503 },
    { lat: 25.006, lng: 121.51 },
    { lat: 25.002, lng: 121.517 },
  ];
  const cells = voronoiCells(centers, bbox);
  const asPolygon = (ring: { lat: number; lng: number }[]): GeoJSON.Polygon => ({
    type: 'Polygon',
    coordinates: [[...ring.map((p) => [p.lng, p.lat]), [ring[0].lng, ring[0].lat]]],
  });

  it('每個中心點都在自己的區塊內', () => {
    centers.forEach((c, i) => expect(pointInPolygon(c, asPolygon(cells[i]))).toBe(true));
  });

  it('範圍內任一點恰好落在一個區塊，而且是離它最近的中心點', () => {
    for (let lat = 25.0005; lat < 25.01; lat += 0.0013) {
      for (let lng = 121.5005; lng < 121.52; lng += 0.0017) {
        const p = { lat, lng };
        const owners = cells.map((c, i) => (pointInPolygon(p, asPolygon(c)) ? i : -1)).filter((i) => i >= 0);
        const nearest = centers.map((c, i) => [distanceMeters(p, c), i]).sort((a, b) => a[0] - b[0])[0][1];
        expect(owners).toEqual([nearest]);
      }
    }
  });
});
