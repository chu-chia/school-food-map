import type { Map as MapLibreMap } from 'maplibre-gl';

import { buildingConfig as cfg } from '../../config/mapStyle';

const OWN_LAYER_ID = 'food-map-buildings-3d';

/** 可能的 3D 建築圖層；其他圖層要插在它下方時用 */
export const BUILDING_LAYER_IDS = [cfg.existingLayerId, OWN_LAYER_ID].filter(Boolean) as string[];

const COLORS = {
  light: ['#e4ddd2', '#c9bfb0', '#b3a794'],
  dark: ['#2a2e35', '#353a43', '#434955'],
};

/**
 * 確保目前的底圖有 3D 建築（開發文件 §11.5）：
 * 樣式內建建築圖層就調整它的顏色；沒有就自行加上；找不到建築資料來源則只停用 3D 建築。
 * 切換深淺色會換底圖，所以每次樣式載入後都要呼叫，重複呼叫不會重複新增。
 */
export function applyBuildingLayer(map: MapLibreMap, theme: 'light' | 'dark') {
  if (!map.getSource(cfg.sourceId)) return;
  const height = ['coalesce', ['get', cfg.heightProperty], 8];
  const [low, mid, high] = COLORS[theme];
  const color = ['interpolate', ['linear'], height, 0, low, 60, mid, 150, high];

  const existing = cfg.existingLayerId && map.getLayer(cfg.existingLayerId) ? cfg.existingLayerId : null;
  const layerId = existing ?? OWN_LAYER_ID;

  if (!existing && !map.getLayer(OWN_LAYER_ID)) {
    // 插在第一個文字圖層之前，路名與店家標記才會在建築上方
    const firstSymbol = map.getStyle().layers.find((l) => l.type === 'symbol')?.id;
    map.addLayer(
      {
        id: OWN_LAYER_ID,
        type: 'fill-extrusion',
        source: cfg.sourceId,
        'source-layer': cfg.sourceLayer,
        minzoom: 14,
        paint: {
          'fill-extrusion-height': height as never,
          'fill-extrusion-base': ['coalesce', ['get', cfg.minHeightProperty], 0],
        },
      },
      firstSymbol,
    );
  }
  map.setPaintProperty(layerId, 'fill-extrusion-color', color);
  map.setPaintProperty(layerId, 'fill-extrusion-opacity', theme === 'dark' ? 0.9 : 0.85);
}
