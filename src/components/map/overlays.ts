import type { GeoJSONSource, Map as MapLibreMap } from 'maplibre-gl';

import { ZONE_IDS, type ZoneId } from '../../domain/types';
import { BUILDING_LAYER_IDS } from './buildings';

// 區域範圍（M-8）與北商校區底色，畫在 3D 建築「下方」：
// 宣告式的 <Layer> 無法保證插在建築圖層之前，所以跟 3D 建築一樣在每次樣式載入後以程式加入

const ZONE_COLORS: Record<'light' | 'dark', Record<ZoneId, string>> = {
  light: { A: '#3b6fd8', B: '#8e5bd8', C: '#1a9e8f', D: '#d0508f', E: '#5b7083' },
  dark: { A: '#5ea0ff', B: '#b275ff', C: '#21e6c1', D: '#ff62b0', E: '#70d7ff' },
};
const CAMPUS_COLOR = { light: '#1f4e8c', dark: '#7fb2ff' };

export interface OverlayOptions {
  zones: GeoJSON.FeatureCollection<GeoJSON.Polygon> | null;
  campus: GeoJSON.Feature<GeoJSON.Polygon> | null;
  theme: 'light' | 'dark';
  activeZones: ZoneId[];
  showZones: boolean;
}

const EMPTY: GeoJSON.FeatureCollection = { type: 'FeatureCollection', features: [] };

// 記住每個來源最後一次設定的資料，資料沒變就不重新 setData
const lastData = new WeakMap<MapLibreMap, Map<string, unknown>>();

function upsertSource(map: MapLibreMap, id: string, data: GeoJSON.GeoJSON, key: unknown = data) {
  let seen = lastData.get(map);
  if (!seen) lastData.set(map, (seen = new Map()));
  const src = map.getSource(id) as GeoJSONSource | undefined;
  if (!src) map.addSource(id, { type: 'geojson', data });
  else if (seen.get(id) !== key) src.setData(data);
  seen.set(id, key);
}

function beforeBuildings(map: MapLibreMap): string | undefined {
  const building = BUILDING_LAYER_IDS.find((id) => map.getLayer(id));
  return building ?? map.getStyle().layers.find((l) => l.type === 'symbol')?.id;
}

/** 可重複呼叫：缺什麼補什麼，並依目前主題、選取區域更新樣式 */
export function applyOverlays(map: MapLibreMap, o: OverlayOptions) {
  const colors = ZONE_COLORS[o.theme];
  const zoneColor = ['match', ['get', 'id'], ...ZONE_IDS.flatMap((z) => [z, colors[z]]), '#888'];
  const hasActiveZones = o.activeZones.length > 0;
  const isActive = ['in', ['get', 'id'], ['literal', o.activeZones]];
  const before = beforeBuildings(map);

  upsertSource(map, 'campus', o.campus ?? EMPTY);
  upsertSource(map, 'zones', o.zones ?? EMPTY);
  upsertSource(
    map,
    'zone-labels',
    {
      type: 'FeatureCollection',
      features: (o.zones?.features ?? []).map((f) => ({
        type: 'Feature',
        properties: { id: f.properties?.id, label: `${f.properties?.id} ${f.properties?.name}` },
        geometry: { type: 'Point', coordinates: [f.properties?.labelLng, f.properties?.labelLat] },
      })),
    },
    o.zones, // 標籤由 zones 衍生，zones 沒變就不用更新
  );

  if (!map.getLayer('campus-fill')) {
    map.addLayer({ id: 'campus-fill', type: 'fill', source: 'campus', paint: {} }, before);
    map.addLayer({ id: 'campus-line', type: 'line', source: 'campus', paint: { 'line-width': 1.5 } }, before);
  }
  if (!map.getLayer('zones-fill')) {
    map.addLayer({ id: 'zones-fill', type: 'fill', source: 'zones', paint: {} }, before);
    map.addLayer({ id: 'zones-line', type: 'line', source: 'zones', layout: { 'line-join': 'round' }, paint: { 'line-dasharray': [2, 1.5] } }, before);
    // 區域名稱放在最上層，放大到看得清楚單一店家時就隱藏
    map.addLayer({
      id: 'zone-labels',
      type: 'symbol',
      source: 'zone-labels',
      maxzoom: 16.5,
      layout: { 'text-field': ['get', 'label'], 'text-font': ['Noto Sans Bold'], 'text-size': 14, 'text-allow-overlap': true },
      paint: { 'text-halo-width': 2 },
    });
  }

  map.setPaintProperty('campus-fill', 'fill-color', CAMPUS_COLOR[o.theme]);
  map.setPaintProperty('campus-fill', 'fill-opacity', o.theme === 'dark' ? 0.25 : 0.14);
  map.setPaintProperty('campus-line', 'line-color', CAMPUS_COLOR[o.theme]);

  // 有選區域時，該區加深、其他區淡化
  map.setPaintProperty('zones-fill', 'fill-color', zoneColor);
  // 3D 模式下地面大多被建築遮住，填色要夠濃、邊界要夠粗才看得出來
  const dark = o.theme === 'dark';
  map.setPaintProperty('zones-fill', 'fill-opacity', hasActiveZones ? ['case', isActive, dark ? 0.42 : 0.26, dark ? 0.08 : 0.03] : dark ? 0.26 : 0.13);
  map.setPaintProperty('zones-line', 'line-color', zoneColor);
  map.setPaintProperty('zones-line', 'line-width', hasActiveZones ? ['case', isActive, dark ? 5 : 4, dark ? 2 : 1.5] : dark ? 3.5 : 2.5);
  map.setPaintProperty('zones-line', 'line-opacity', hasActiveZones ? ['case', isActive, 1, dark ? 0.65 : 0.5] : dark ? 1 : 0.9);
  map.setPaintProperty('zone-labels', 'text-color', zoneColor);
  map.setPaintProperty('zone-labels', 'text-halo-color', o.theme === 'dark' ? '#101318' : '#ffffff');
  map.setPaintProperty('zone-labels', 'text-halo-width', dark ? 3 : 2);
  map.setPaintProperty('zone-labels', 'text-opacity', hasActiveZones ? ['case', isActive, 1, 0.45] : 1);

  const visibility = o.showZones ? 'visible' : 'none';
  for (const id of ['zones-fill', 'zones-line', 'zone-labels']) map.setLayoutProperty(id, 'visibility', visibility);
}

export function zoneBounds(zones: GeoJSON.FeatureCollection<GeoJSON.Polygon> | null, activeZones: ZoneId[]) {
  const rings = zones?.features.filter((f) => activeZones.includes(f.properties?.id)).map((f) => f.geometry.coordinates[0]) ?? [];
  if (!rings.length) return null;
  const coordinates = rings.flat();
  const lngs = coordinates.map((c) => c[0]);
  const lats = coordinates.map((c) => c[1]);
  return [
    [Math.min(...lngs), Math.min(...lats)],
    [Math.max(...lngs), Math.max(...lats)],
  ] as [[number, number], [number, number]];
}
