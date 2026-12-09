import type { FilterSpecification, Map as MapLibreMap } from 'maplibre-gl';

// 簡化底圖：只保留路名、單行道箭頭、火車／捷運站、景點地標與商店（含便利商店），
// 其餘文字與圖示（醫院、廁所、公車站牌、道路編號、社區名稱…）都隱藏，讓店家標記更清楚。
// 底圖內建的餐廳圖示也一併隱藏，避免和我們的店家標記重複、又不受篩選影響。

/** 保留的 POI 類別（OpenMapTiles poi 圖層的 class）；便利商店屬於 shop */
const KEEP_POI_CLASSES = ['railway', 'rail', 'attraction', 'shop', 'grocery', 'clothing_store', 'jewelry'];
/** 商店類中屬於餐飲的細分類（subclass，即 OSM 原始標籤）：這些已在店家資料中，不重複顯示 */
const FOOD_SUBCLASSES = ['bakery', 'pastry', 'confectionery', 'beverages', 'tea', 'coffee', 'deli', 'ice_cream'];
// 標記：寫進篩選條件裡，用來判斷這個圖層是否已經處理過
const MARKER = 'food-map-simplified';

const keepPoi: FilterSpecification = [
  'all',
  ['match', ['get', 'class'], [...KEEP_POI_CLASSES, MARKER], true, false],
  ['!', ['match', ['get', 'subclass'], FOOD_SUBCLASSES, true, false]],
];

/** 路名與單行道箭頭保留；道路編號盾牌、地名、水域名稱隱藏 */
function shouldHide(layerId: string, sourceLayer: string): boolean {
  if (sourceLayer === 'transportation_name') return /shield/.test(layerId);
  return ['place', 'water_name', 'waterway', 'aerodrome_label', 'mountain_peak', 'housenumber'].includes(sourceLayer);
}

/** 可重複呼叫；切換底圖（深淺色）後要再呼叫一次 */
export function simplifyBasemap(map: MapLibreMap) {
  for (const layer of map.getStyle().layers) {
    if (layer.type !== 'symbol' || !('source-layer' in layer) || !layer['source-layer']) continue;
    const sourceLayer = layer['source-layer'];

    if (sourceLayer === 'poi') {
      const current = map.getFilter(layer.id);
      if (JSON.stringify(current ?? null).includes(MARKER)) continue;
      map.setFilter(layer.id, current ? (['all', current, keepPoi] as FilterSpecification) : keepPoi);
    } else if (shouldHide(layer.id, sourceLayer) && map.getLayoutProperty(layer.id, 'visibility') !== 'none') {
      map.setLayoutProperty(layer.id, 'visibility', 'none');
    }
  }
}
