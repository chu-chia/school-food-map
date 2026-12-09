import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Map, {
  AttributionControl,
  GeolocateControl,
  Layer,
  NavigationControl,
  Popup,
  Source,
  type MapLayerMouseEvent,
  type MapRef,
} from 'react-map-gl/maplibre';
import type { GeoJSONSource } from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';

import { CAMPUS_CENTER, LABEL_FONT, MAP_STYLE_DARK_URL, MAP_STYLE_URL, VIEW_2D, VIEW_3D } from '../../config/mapStyle';
import { landmarkToFeature, shopToFeature, toFeatureCollection } from '../../domain/geo';
import { priceInfo } from '../../domain/labels';
import type { Landmark, OpenInfo, Shop, Zone, ZoneId } from '../../domain/types';
import type { WalkRoute } from '../../hooks/useRoute';
import { useUiStore } from '../../store/uiStore';
import { OpenBadge } from '../shop/OpenBadge';
import { PriceChip } from '../shop/PriceChip';
import { simplifyBasemap } from './basemap';
import { applyBuildingLayer } from './buildings';
import { applyOverlays, zoneBounds, type OverlayOptions } from './overlays';

// 群集在 zoom ≤ 16 的圖磚合併；GeoJSON 圖磚以整數層級計算（17.5 用的是第 17 層），
// 所以選取店家時飛到 17 以上，店家一定會以單點顯示
const CLUSTER_MAX_ZOOM = 16;
const EMPTY: GeoJSON.FeatureCollection = { type: 'FeatureCollection', features: [] };

// 各主題的地圖配色；價位色碼見開發文件 §2.1
const PALETTE = {
  light: { stroke: '#ffffff', symbolText: '#ffffff', clusterStroke: '#ffffff', clusterGlow: '#06b6d4', label: '#1f2a36', halo: '#ffffff', campus: '#1f4e8c', landmark: '#5b6b7a', route: '#1f4e8c', routeCasing: '#ffffff' },
  dark: { stroke: '#101318', symbolText: '#ffffff', clusterStroke: '#67e8f9', clusterGlow: '#22d3ee', label: '#e6e9ee', halo: '#101318', campus: '#7fb2ff', landmark: '#9aa7b6', route: '#7fb2ff', routeCasing: '#101318' },
} as const;

const priceMatch = (theme: 'light' | 'dark') => {
  const key = theme === 'dark' ? 'darkColor' : 'color';
  return ['match', ['get', 'price'], 'g', priceInfo.g[key], 'y', priceInfo.y[key], 'o', priceInfo.o[key], 'r', priceInfo.r[key], '#888'];
};

const priceSymbol = ['match', ['get', 'price'], 'g', '$', 'y', '$$', 'o', '$$$', '$$$$'];

interface Props {
  shops: Shop[];
  landmarks: Landmark[];
  is3D: boolean;
  theme: 'light' | 'dark';
  selectedShop: Shop | null;
  selectedInfo?: OpenInfo;
  route: WalkRoute | null;
  /** 資訊面板開著時會蓋住地圖左側（手機為下半部），移動地圖時要避開 */
  detailOpen: boolean;
  zones: Zone[];
  campus: GeoJSON.Polygon | null;
  /** 目前篩選的區域：地圖會加深該區並移過去 */
  activeZones: ZoneId[];
  showZones: boolean;
  hoveredShopId?: string;
  onSelect: (id: string | null) => void;
  /** 地圖無法使用（WebGL 失效、底圖載入失敗）時通知外層改為只顯示清單 */
  onUnavailable: (reason: string) => void;
}

const prefersReducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const isMobile = () => window.matchMedia('(max-width: 767px)').matches;

// 面板蓋住的區域要留白，目標才會出現在看得到的地方（padding 不可傳 undefined）
// 桌機：資訊面板疊在地圖左側；手機：清單或資訊面板在下方。直接量畫面上面板的實際大小
function mapPadding(base: number, detailOpen: boolean) {
  const panel = detailOpen ? document.querySelector('.detail-panel')?.getBoundingClientRect() : undefined;
  const mapRect = document.querySelector('.map-area')?.getBoundingClientRect();
  // 地圖延伸到半透明導覽列下面，被導覽列蓋住的高度也要留白
  const topbarBottom = document.querySelector('.topbar')?.getBoundingClientRect().bottom ?? 0;
  const underTopbar = mapRect ? Math.max(0, topbarBottom - mapRect.top) : 0;
  if (isMobile()) {
    // 面板是往下移動來收合的，用它「露出的頂端」計算實際蓋住多少地圖
    const covered = panel && mapRect ? Math.max(0, mapRect.bottom - panel.top) : window.innerHeight * 0.3;
    return { top: underTopbar + 60 + base, bottom: covered + base, left: base, right: base };
  }
  const covered = panel ? Math.max(0, panel.right - (mapRect?.left ?? 0)) : 0;
  return { top: underTopbar + base, bottom: base, left: covered + base, right: base };
}

export function MapView({
  shops,
  landmarks,
  is3D,
  theme,
  selectedShop,
  selectedInfo,
  route,
  detailOpen,
  zones,
  campus,
  activeZones,
  showZones,
  hoveredShopId,
  onSelect,
  onUnavailable,
}: Props) {
  const mapRef = useRef<MapRef>(null);
  const prevSelectedId = useRef<string | null>(null);
  // 彈出框被「移除」時也會觸發 onClose（例如離開地圖頁），要分辨是不是使用者按了 ×
  const mountedRef = useRef(true);
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);
  const selectedIdRef = useRef(selectedShop?.id);
  selectedIdRef.current = selectedShop?.id;
  const [loaded, setLoaded] = useState(false);
  // 手機上店家資訊已在底部卡片顯示，不再用彈出框（會擋住地圖）
  const [mobile, setMobile] = useState(isMobile);
  useEffect(() => {
    const mq = window.matchMedia('(max-width: 767px)');
    const onChange = () => setMobile(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);
  const setUserLocation = useUiStore((s) => s.setUserLocation);
  const fitRouteRequest = useUiStore((s) => s.fitRouteRequest);
  const resetMapRequest = useUiStore((s) => s.resetMapRequest);
  const prevHoveredId = useRef<string | null>(null);

  const shopData = useMemo(() => toFeatureCollection(shops, shopToFeature), [shops]);
  const landmarkData = useMemo(() => toFeatureCollection(landmarks, landmarkToFeature), [landmarks]);
  const colors = PALETTE[theme];

  const zoneData = useMemo<GeoJSON.FeatureCollection<GeoJSON.Polygon> | null>(
    () =>
      zones.length
        ? {
            type: 'FeatureCollection',
            features: zones.map((z) => ({
              type: 'Feature',
              properties: { id: z.id, name: z.name, labelLat: z.labelPoint.lat, labelLng: z.labelPoint.lng },
              geometry: z.polygon,
            })),
          }
        : null,
    [zones],
  );
  const campusData = useMemo<GeoJSON.Feature<GeoJSON.Polygon> | null>(
    () => (campus ? { type: 'Feature', properties: {}, geometry: campus } : null),
    [campus],
  );
  // 最新的圖層設定；樣式重新載入時（切換深淺色）要用它重建
  const overlayRef = useRef<OverlayOptions>({ zones: zoneData, campus: campusData, theme, activeZones, showZones });
  overlayRef.current = { zones: zoneData, campus: campusData, theme, activeZones, showZones };

  // 切換 2D／3D：只改變視角
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const view = is3D ? VIEW_3D : VIEW_2D;
    map.easeTo({ pitch: view.pitch, bearing: view.bearing, duration: prefersReducedMotion() ? 0 : 1000 });
  }, [is3D]);

  // 選取店家：更新 feature state 並飛過去（zoom 要超過群集上限，店家才會展開成單點）
  // 依賴 loaded：直接開啟 /shop/:id 時，要等地圖載入完才能選取
  useEffect(() => {
    const map = mapRef.current?.getMap();
    if (!loaded || !map || !map.getSource('shops')) return;
    if (prevSelectedId.current) {
      map.setFeatureState({ source: 'shops', id: prevSelectedId.current }, { selected: false });
    }
    if (selectedShop) {
      map.setFeatureState({ source: 'shops', id: selectedShop.id }, { selected: true });
      const target = {
        center: [selectedShop.location.lng, selectedShop.location.lat] as [number, number],
        zoom: Math.max(map.getZoom(), CLUSTER_MAX_ZOOM + 1),
        padding: mapPadding(0, true),
      };
      if (prefersReducedMotion()) map.jumpTo(target);
      else map.flyTo({ ...target, duration: 1200 });
    }
    prevSelectedId.current = selectedShop?.id ?? null;
  }, [selectedShop, loaded]);

  // 「在地圖上看路線」：把整條路線放進畫面；只在使用者按下按鈕時執行
  const routeRef = useRef(route);
  routeRef.current = route;
  useEffect(() => {
    const map = mapRef.current?.getMap();
    const current = routeRef.current;
    if (!fitRouteRequest || !map || !current) return;
    const coords = current.geometry.coordinates;
    const lngs = coords.map((c) => c[0]);
    const lats = coords.map((c) => c[1]);
    map.fitBounds(
      [
        [Math.min(...lngs), Math.min(...lats)],
        [Math.max(...lngs), Math.max(...lats)],
      ],
      { padding: mapPadding(60, detailOpen), duration: prefersReducedMotion() ? 0 : 1000, pitch: map.getPitch(), bearing: map.getBearing() },
    );
  }, [fitRouteRequest]);

  useEffect(() => {
    const map = mapRef.current?.getMap();
    if (!resetMapRequest || !map) return;
    const view = is3D ? VIEW_3D : VIEW_2D;
    map.easeTo({ center: [CAMPUS_CENTER.lng, CAMPUS_CENTER.lat], zoom: view.zoom, pitch: view.pitch, bearing: view.bearing, duration: prefersReducedMotion() ? 0 : 900 });
  }, [resetMapRequest, is3D]);

  // 清單卡片與地圖標記互相呼應
  useEffect(() => {
    const map = mapRef.current?.getMap();
    if (!loaded || !map?.getSource('shops')) return;
    if (prevHoveredId.current) map.setFeatureState({ source: 'shops', id: prevHoveredId.current }, { hovered: false });
    if (hoveredShopId) map.setFeatureState({ source: 'shops', id: hoveredShopId }, { hovered: true });
    prevHoveredId.current = hoveredShopId ?? null;
  }, [hoveredShopId, loaded]);

  // WebGL context 遺失時改為只顯示清單（§11.6）
  useEffect(() => {
    if (!loaded) return;
    const canvas = mapRef.current?.getMap().getCanvas();
    const handleLost = () => onUnavailable('地圖繪製中斷（WebGL 失效），已切換為清單模式。');
    canvas?.addEventListener('webglcontextlost', handleLost);
    return () => canvas?.removeEventListener('webglcontextlost', handleLost);
  }, [loaded, onUnavailable]);

  // 每次底圖樣式載入或更換（切換深淺色）後，補上 3D 建築並還原選取狀態
  const themeRef = useRef(theme);
  themeRef.current = theme;
  // 注意：換底圖期間 isStyleLoaded() 會一直是 false，不能用它判斷；applyBuildingLayer 可安全重複呼叫
  const handleStyleData = useCallback(() => {
    const map = mapRef.current?.getMap();
    if (!map) return;
    try {
      applyBuildingLayer(map, themeRef.current);
      applyOverlays(map, overlayRef.current);
      simplifyBasemap(map);
      const id = prevSelectedId.current;
      if (id && map.getSource('shops') && !map.getFeatureState({ source: 'shops', id }).selected) {
        map.setFeatureState({ source: 'shops', id }, { selected: true });
      }
    } catch {
      // 樣式切換到一半時可能暫時無法修改圖層，下一次 styledata 會再處理
    }
  }, []);

  useEffect(() => {
    handleStyleData();
  }, [theme, zoneData, campusData, activeZones, showZones, handleStyleData]);

  // 選了區域：移到該區（正在看某間店時不打斷）
  useEffect(() => {
    const map = mapRef.current?.getMap();
    if (!loaded || !map || !activeZones.length || selectedShop) return;
    const bounds = zoneBounds(zoneData, activeZones);
    if (!bounds) return;
    map.fitBounds(bounds, {
      padding: mapPadding(40, false),
      duration: prefersReducedMotion() ? 0 : 1000,
      pitch: map.getPitch(),
      bearing: map.getBearing(),
    });
    // 只在區域改變或地圖剛載入時執行
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeZones, loaded, zoneData]);

  const handleLoad = () => {
    const map = mapRef.current?.getMap();
    if (!map) return;
    if (import.meta.env.DEV) (window as unknown as { __map: unknown }).__map = map; // 方便在 console 除錯
    map.on('styledata', handleStyleData);
    map.on('style.load', handleStyleData);
    handleStyleData();
    setLoaded(true);
    // 版權標示預設收起，只留 ⓘ 按鈕（MapLibre 的精簡模式一開始會展開，要等使用者拖動地圖才收）
    requestAnimationFrame(() => {
      const attrib = map.getContainer().querySelector('.maplibregl-ctrl-attrib');
      attrib?.classList.remove('maplibregl-compact-show');
      attrib?.removeAttribute('open');
    });
  };

  const handleClick = async (e: MapLayerMouseEvent) => {
    const feature = e.features?.[0];
    if (!feature) {
      onSelect(null);
      return;
    }
    const map = mapRef.current?.getMap();
    if (!map) return;
    if (feature.layer.id === 'clusters') {
      const source = map.getSource('shops') as GeoJSONSource;
      const zoom = await source.getClusterExpansionZoom(feature.properties.cluster_id);
      const [lng, lat] = (feature.geometry as GeoJSON.Point).coordinates;
      map.easeTo({ center: [lng, lat], zoom, duration: prefersReducedMotion() ? 0 : 600 });
      return;
    }
    onSelect(String(feature.properties.id));
  };

  const initialView = is3D ? VIEW_3D : VIEW_2D;
  const styleUrl = theme === 'dark' ? MAP_STYLE_DARK_URL : MAP_STYLE_URL;

  return (
    <Map
      ref={mapRef}
      mapStyle={styleUrl}
      initialViewState={{ longitude: CAMPUS_CENTER.lng, latitude: CAMPUS_CENTER.lat, ...initialView }}
      maxBounds={[121.5, 25.03, 121.55, 25.058]}
      minZoom={14}
      maxPitch={70}
      interactiveLayerIds={['clusters', 'shop-dot', 'shop-price']}
      onLoad={handleLoad}
      onClick={handleClick}
      onError={(e) => {
        // 只有底圖樣式本身載入失敗才降級；個別圖磚失敗 MapLibre 會自行重試
        const err = e.error as (Error & { url?: string }) | undefined;
        if (!loaded && (err?.url === styleUrl || err?.message?.includes(styleUrl))) {
          onUnavailable('底圖載入失敗，暫時無法顯示地圖。');
        }
      }}
      style={{ position: 'absolute', inset: 0 }}
      attributionControl={false}
    >
      {/* 地圖資料來源（OSM 授權要求要標示）：精簡成 ⓘ 按鈕，點開才顯示完整文字 */}
      <AttributionControl position="bottom-right" compact />
      <NavigationControl position="bottom-right" visualizePitch />
      {/* 定位只在使用者按下按鈕後才要求權限（§4.5） */}
      <GeolocateControl
        position="bottom-right"
        showAccuracyCircle
        fitBoundsOptions={{ maxZoom: 17 }}
        onGeolocate={(e) =>
          setUserLocation({ lat: e.coords.latitude, lng: e.coords.longitude, accuracy: e.coords.accuracy })
        }
        onOutOfMaxBounds={(e) =>
          setUserLocation(
            { lat: e.coords.latitude, lng: e.coords.longitude, accuracy: e.coords.accuracy },
            '你目前不在地圖範圍內，距離僅供參考。',
          )
        }
        onError={async () => {
          // MapLibre 轉發的錯誤事件拿不到 code，改問瀏覽器目前的定位權限
          const state = await navigator.permissions
            ?.query({ name: 'geolocation' })
            .then((p) => p.state)
            .catch(() => undefined);
          setUserLocation(
            null,
            state === 'denied' ? '未取得定位權限，距離將以北商正門計算。' : '暫時無法取得你的位置，請稍後再試。',
          );
        }}
      />

      {/* 路線放在最前面宣告，圖層才會在店家標記下方 */}
      <Source id="route" type="geojson" data={route ?? EMPTY}>
        <Layer
          id="route-casing"
          type="line"
          layout={{ 'line-join': 'round', 'line-cap': 'round' }}
          paint={{ 'line-color': colors.routeCasing, 'line-width': 8, 'line-opacity': 0.9 }}
        />
        <Layer
          id="route-line"
          type="line"
          layout={{ 'line-join': 'round', 'line-cap': 'round' }}
          paint={{ 'line-color': colors.route, 'line-width': 4.5, 'line-dasharray': [1, 1.6] }}
        />
      </Source>

      <Source id="landmarks" type="geojson" data={landmarkData}>
        <Layer
          id="landmark-dot"
          type="circle"
          paint={{
            'circle-color': ['match', ['get', 'kind'], 'campus', colors.campus, colors.landmark],
            'circle-radius': ['match', ['get', 'kind'], 'campus', 8, 5],
            'circle-stroke-color': colors.stroke,
            'circle-stroke-width': 2,
            'circle-pitch-alignment': 'viewport',
          }}
        />
        <Layer
          id="landmark-label"
          type="symbol"
          layout={{
            'text-field': ['get', 'name'],
            'text-font': LABEL_FONT,
            'text-size': ['match', ['get', 'kind'], 'campus', 15, 12],
            'text-offset': [0, 1.2],
            'text-anchor': 'top',
          }}
          paint={{ 'text-color': colors.label, 'text-halo-color': colors.halo, 'text-halo-width': 1.5 }}
        />
      </Source>

      {/* 篩選改變時由 data 變化觸發 setData，群集數字才會與清單一致 */}
      <Source
        id="shops"
        type="geojson"
        data={shopData}
        promoteId="id"
        cluster
        clusterRadius={55}
        clusterMaxZoom={CLUSTER_MAX_ZOOM}
      >
        <Layer
          id="cluster-glow"
          type="circle"
          filter={['has', 'point_count']}
          paint={{
            'circle-color': colors.clusterGlow,
            'circle-radius': ['step', ['get', 'point_count'], 22, 8, 27, 25, 33, 60, 39],
            'circle-opacity': theme === 'dark' ? 0.34 : 0.2,
            'circle-blur': 0.72,
            'circle-pitch-alignment': 'viewport',
          }}
        />
        <Layer
          id="clusters"
          type="circle"
          filter={['has', 'point_count']}
          paint={{
            'circle-color': ['step', ['get', 'point_count'], '#0891b2', 8, '#4f46e5', 25, '#7c3aed', 60, '#c026d3'],
            'circle-radius': ['step', ['get', 'point_count'], 14, 8, 18, 25, 22, 60, 26],
            'circle-stroke-color': colors.clusterStroke,
            'circle-stroke-width': theme === 'dark' ? 1.5 : 2,
            'circle-opacity': theme === 'dark' ? 0.88 : 0.84,
            'circle-pitch-alignment': 'viewport',
          }}
        />
        <Layer
          id="cluster-count"
          type="symbol"
          filter={['has', 'point_count']}
          layout={{ 'text-field': ['get', 'point_count_abbreviated'], 'text-font': LABEL_FONT, 'text-size': 12 }}
          paint={{ 'text-color': colors.symbolText, 'text-halo-color': 'rgba(15, 23, 42, 0.42)', 'text-halo-width': 0.7 }}
        />
        <Layer
          id="shop-dot"
          type="circle"
          filter={['!', ['has', 'point_count']]}
          paint={{
            'circle-color': priceMatch(theme) as never,
            'circle-radius': ['case', ['boolean', ['feature-state', 'selected'], false], 15, ['boolean', ['feature-state', 'hovered'], false], 14, 11],
            'circle-stroke-color': colors.stroke,
            'circle-stroke-width': ['case', ['boolean', ['feature-state', 'selected'], false], 4, ['boolean', ['feature-state', 'hovered'], false], 3, 2],
            'circle-pitch-alignment': 'viewport',
          }}
        />
        <Layer
          id="shop-price"
          type="symbol"
          filter={['!', ['has', 'point_count']]}
          layout={{
            'text-field': priceSymbol as never,
            'text-font': LABEL_FONT,
            'text-size': 10,
            'text-allow-overlap': true,
            'text-ignore-placement': true,
          }}
          paint={{ 'text-color': colors.symbolText }}
        />
      </Source>

      {selectedShop && !mobile && (
        <Popup
          longitude={selectedShop.location.lng}
          latitude={selectedShop.location.lat}
          offset={18}
          closeOnClick={false}
          onClose={() => {
            // 等這一輪畫面更新結束再判斷：地圖已卸載（換頁）或已改選別的狀態時不導頁，
            // 否則從選單點「學生小撇步」會先到 /tips 又被拉回地圖
            const id = selectedShop.id;
            window.setTimeout(() => {
              if (mountedRef.current && selectedIdRef.current === id) onSelect(null);
            }, 0);
          }}
          maxWidth="260px"
        >
          <div className="popup">
            <strong>{selectedShop.name}</strong>
            <div className="popup-meta">
              <PriceChip price={selectedShop.price} />
              {selectedShop.walkMinutes !== undefined && <span>步行 {selectedShop.walkMinutes} 分</span>}
            </div>
            {selectedInfo && <OpenBadge info={selectedInfo} />}
          </div>
        </Popup>
      )}
    </Map>
  );
}

export default MapView;
