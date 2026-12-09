// 底圖相依設定集中在這裡（開發文件 §11.5）
// 已確認 OpenFreeMap liberty 樣式內建 fill-extrusion 圖層 "building-3d"

export const MAP_STYLE_URL =
  import.meta.env.VITE_MAP_STYLE_URL ?? 'https://tiles.openfreemap.org/styles/liberty';
// 深色底圖沒有內建 3D 建築，由 applyBuildingLayer 自行加上
export const MAP_STYLE_DARK_URL =
  import.meta.env.VITE_MAP_STYLE_DARK_URL ?? 'https://tiles.openfreemap.org/styles/dark';

export interface BuildingLayerConfig {
  sourceId: string;
  sourceLayer: string;
  heightProperty: string;
  minHeightProperty: string;
  existingLayerId?: string;
}

export const buildingConfig: BuildingLayerConfig = {
  sourceId: 'openmaptiles',
  sourceLayer: 'building',
  heightProperty: 'render_height',
  minHeightProperty: 'render_min_height',
  existingLayerId: 'building-3d',
};

// 地圖初始中心：北商校區中心（OSM relation 4638736）
export const CAMPUS_CENTER = { lat: 25.04238, lng: 121.52545 };

/** 地圖可移動範圍 [west, south, east, north]；所有店家與地標都必須在內（tests/property/data.test.ts 檢查） */
export const MAP_BOUNDS: [number, number, number, number] = [121.5, 25.03, 121.55, 25.058];

export const VIEW_2D = { zoom: 16, pitch: 0, bearing: 0 };
export const VIEW_3D = { zoom: 16.3, pitch: 55, bearing: -20 };

export const LABEL_FONT = ['Noto Sans Regular'];
