import { Box, Home, Layers, PanelLeftOpen, PanelRightOpen, RouteOff } from 'lucide-react';
import { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react';
import { useLocation, useMatch, useNavigate } from 'react-router';

import { FilterPanel, ListHeader, filterSummary } from '../components/filters/FilterPanel';
import { LiquidEdgeFilter } from '../components/layout/LiquidEdgeFilter';
import { MapErrorBoundary } from '../components/map/MapErrorBoundary';
import { ShopDetail } from '../components/shop/ShopDetail';
import { ShopList } from '../components/shop/ShopList';
import { EmptyState, ErrorState, LoadingList, MapUnavailable, ShopNotFound } from '../components/states/States';
import { getOpenInfo } from '../domain/openingHours';
import { useFilters } from '../hooks/useFilters';
import { useRoute } from '../hooks/useRoute';
import { useCampus, useFilteredShops, useLandmarks, useShop, useZones } from '../hooks/useShops';
import { useEffectiveTheme } from '../hooks/useTheme';
import { useSheetDrag } from '../hooks/useSheetDrag';
import { useUiStore } from '../store/uiStore';

// 地圖套件動態載入，清單可以先顯示（§4.1）
const MapView = lazy(() => import('../components/map/MapView'));

const isMobile = () => window.matchMedia('(max-width: 767px)').matches;

/** 讀取 CSS 變數（像素），手機面板露出的高度定義在 styles.css，程式與樣式共用同一個數字 */
function cssPx(el: HTMLElement, name: string, fallback: number): number {
  const v = parseFloat(getComputedStyle(el).getPropertyValue(name));
  return Number.isFinite(v) ? v : fallback;
}

function webglSupported(): boolean {
  try {
    const canvas = document.createElement('canvas');
    return !!(canvas.getContext('webgl2') ?? canvas.getContext('webgl'));
  } catch {
    return false;
  }
}

export function MapPage() {
  const selectedId = useMatch('/shop/:id')?.params.id;
  const navigate = useNavigate();
  const location = useLocation();
  const { filters, update, reset } = useFilters();
  const { shops, openInfo, now, isPending, isError, error, refetch } = useFilteredShops();
  const landmarks = useLandmarks();
  const zones = useZones();
  const campus = useCampus();
  const selected = useShop(selectedId);
  const { is3D, toggle3D, panelOpen, setPanelOpen, showFavorites, setShowFavorites, showZones, toggleZones, setLastMapSearch, requestMapReset } = useUiStore();
  const fitRouteRequest = useUiStore((s) => s.fitRouteRequest);
  const theme = useEffectiveTheme();
  // 玻璃折射邊寬：淺色 20px、深色 19px
  const glassBezel = theme === 'dark' ? 19 : 20;
  const route = useRoute(selectedId);
  const [mapError, setMapError] = useState<string | null>(() =>
    webglSupported() ? null : '這個瀏覽器不支援 WebGL，無法顯示地圖。',
  );
  const [listVisible, setListVisible] = useState(true);
  const [detailVisible, setDetailVisible] = useState(true);
  const [routeVisible, setRouteVisible] = useState(true);
  const [hoveredShopId, setHoveredShopId] = useState<string | null>(null);
  const listCollapseRef = useRef<HTMLButtonElement>(null);
  const listReopenRef = useRef<HTMLButtonElement>(null);
  const detailPanelRef = useRef<HTMLElement>(null);
  const detailReopenRef = useRef<HTMLButtonElement>(null);

  // 開啟店家用 push，按上一頁可回到原本的篩選結果（§6.5）；
  // 資訊面板已開著時換另一間店用 replace，避免上一頁要按很多次
  const selectShop = useCallback(
    (id: string | null) =>
      navigate(
        { pathname: id ? `/shop/${id}` : '/', search: location.search },
        { replace: !!id && !!selectedId && id !== selectedId },
      ),
    [navigate, location.search, selectedId],
  );
  const closeDetail = useCallback(() => selectShop(null), [selectShop]);

  // 桌面版：選取新店家時重新展開資訊；使用者仍可單獨收合而不取消選取
  useEffect(() => {
    if (selectedId) {
      setDetailVisible(true);
      setRouteVisible(true);
    }
  }, [selectedId]);

  const collapseList = () => {
    setListVisible(false);
    requestAnimationFrame(() => listReopenRef.current?.focus());
  };
  const reopenList = () => {
    setListVisible(true);
    requestAnimationFrame(() => listCollapseRef.current?.focus());
  };
  const collapseDetail = () => {
    setDetailVisible(false);
    requestAnimationFrame(() => detailReopenRef.current?.focus());
  };
  const reopenDetail = () => {
    setDetailVisible(true);
    requestAnimationFrame(() => detailPanelRef.current?.focus());
  };

  // 記住目前的篩選，從轉盤等頁面回到地圖時還原
  useEffect(() => setLastMapSearch(location.search), [location.search, setLastMapSearch]);
  const handleUnavailable = useCallback((reason: string) => setMapError(reason), []);

  useEffect(() => {
    document.title = '北商美食地圖';
  }, []);

  // Esc 關閉資訊面板
  useEffect(() => {
    if (!selectedId) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && closeDetail();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [selectedId, closeDetail]);

  // 手機：店家資訊先以小卡片從底部露出，地圖保留大部分畫面；往上拉或點一下展開完整資訊
  const [detailExpanded, setDetailExpanded] = useState(false);
  useEffect(() => setDetailExpanded(false), [selectedId]);
  // 按「在地圖上看步行路線」時收合，讓路線有空間顯示
  useEffect(() => {
    if (fitRouteRequest) setDetailExpanded(false);
  }, [fitRouteRequest]);

  // 手機：開店家資訊時先收起清單，關閉後恢復原本的狀態
  const panelBeforeDetail = useRef<boolean | null>(null);
  useEffect(() => {
    if (!isMobile()) return;
    if (selectedId && panelBeforeDetail.current === null) {
      panelBeforeDetail.current = useUiStore.getState().panelOpen;
      setPanelOpen(false);
    } else if (!selectedId && panelBeforeDetail.current !== null) {
      setPanelOpen(panelBeforeDetail.current);
      panelBeforeDetail.current = null;
    }
  }, [selectedId, setPanelOpen]);

  const listSheet = useSheetDrag<HTMLElement>({
    open: panelOpen,
    setOpen: setPanelOpen,
    peek: (el) => cssPx(el, '--sheet-peek', 180),
    // 清單本身要能捲動，不從清單區開始拖曳；展開時清單捲到最頂端再往下拉可收合
    canStart: (t) => !t.closest('.panel-scroll'),
    scrollArea: '.panel-scroll',
    // 點空白處只負責展開，避免在展開狀態誤觸收合
    onTap: () => !panelOpen && setPanelOpen(true),
  });
  const detailSheet = useSheetDrag<HTMLElement>({
    open: detailExpanded,
    setOpen: setDetailExpanded,
    peek: (el) => cssPx(el, '--detail-peek', 212),
    // 收合時整張卡片都能拖；展開後從把手拖，或內容捲到最頂端再往下拉
    canStart: (t) => !detailExpanded || !!t.closest('.detail-grip'),
    scrollArea: '.detail-scroll',
  });

  const selectedShop = selected.data ?? null;
  const selectedInfo = selectedShop ? (openInfo.get(selectedShop.id) ?? getOpenInfo(selectedShop, now)) : undefined;

  // 資訊面板與清單並存（像 Google 地圖）：清單保留捲動位置與篩選，面板開在旁邊
  let detailBody;
  if (selectedId) {
    if (selected.isPending) detailBody = <LoadingList />;
    else if (!selectedShop || selectedShop.status === 'closed') detailBody = <ShopNotFound onBack={closeDetail} />;
    else detailBody = (
      <ShopDetail
        shop={selectedShop}
        info={selectedInfo!}
        now={now}
        onClose={closeDetail}
        onCollapse={collapseDetail}
      />
    );
  }

  let panelBody;
  if (isPending) {
    panelBody = <LoadingList />;
  } else if (isError) {
    panelBody = <ErrorState message={error.message} onRetry={() => refetch()} />;
  } else if (!shops.length) {
    panelBody = (
      <EmptyState
        summary={[...filterSummary(filters), ...(showFavorites ? ['只看收藏'] : [])]}
        onClear={() => {
          reset();
          setShowFavorites(false);
        }}
      />
    );
  } else {
    panelBody = <ShopList shops={shops} openInfo={openInfo} selectedId={selectedId} onSelect={selectShop} onHover={setHoveredShopId} />;
  }

  return (
    <div className="layout" data-list-visible={listVisible} data-detail-visible={detailVisible}>
      <aside
        ref={listSheet.ref}
        className="side-panel"
        data-open={panelOpen}
        aria-label="篩選與店家清單"
        onPointerDown={listSheet.onPointerDown}
        // 手機：點搜尋框時展開清單，輸入時才看得到結果
        onFocusCapture={(e) => {
          if (isMobile() && !panelOpen && (e.target as HTMLElement).matches('input[type="search"]')) setPanelOpen(true);
        }}
      >
        <button
          type="button"
          className="sheet-handle"
          data-sheet-toggle
          aria-expanded={panelOpen}
          onClick={listSheet.guardClick(() => setPanelOpen(!panelOpen))}
        >
          <span className="sheet-grip" aria-hidden="true" />
          {panelOpen ? '收起清單' : isPending ? '展開清單' : `展開清單（${shops.length} 間）`}
        </button>

        <h1 className="visually-hidden">北商美食地圖</h1>
        <FilterPanel filters={filters} update={update} reset={reset} onCollapse={collapseList} collapseButtonRef={listCollapseRef} />
        <ListHeader count={shops.length} loading={isPending} filters={filters} update={update} />
        <div className="panel-scroll">{panelBody}</div>
      </aside>

      {selectedId && (
        <aside
          ref={(node) => {
            detailSheet.ref.current = node;
            detailPanelRef.current = node;
          }}
          className="detail-panel"
          tabIndex={-1}
          data-expanded={detailExpanded}
          aria-label="店家資訊"
          onPointerDown={detailSheet.onPointerDown}
        >
          <button
            type="button"
            className="detail-grip"
            data-sheet-toggle
            aria-expanded={detailExpanded}
            aria-label={detailExpanded ? '收合店家資訊' : '展開店家資訊'}
            onClick={detailSheet.guardClick(() => setDetailExpanded(!detailExpanded))}
          >
            <span className="sheet-grip" aria-hidden="true" />
          </button>
          {/* key 讓換店家時捲回最上面 */}
          <div className="detail-scroll" key={selectedId}>
            {detailBody}
          </div>
        </aside>
      )}

      <main className="map-area" aria-label="店家地圖">
        <div className="desktop-panel-reopen" aria-label="面板顯示控制">
          {!listVisible && (
            <button ref={listReopenRef} type="button" className="map-toggle" onClick={reopenList}>
              <PanelLeftOpen size={16} /> 店家列表
            </button>
          )}
          {selectedId && !detailVisible && (
            <button ref={detailReopenRef} type="button" className="map-toggle" onClick={reopenDetail}>
              <PanelRightOpen size={16} /> 店家資訊
            </button>
          )}
        </div>
        {mapError ? (
          <MapUnavailable reason={mapError} />
        ) : (
          <MapErrorBoundary onError={handleUnavailable}>
          <Suspense fallback={<div className="map-loading">地圖載入中…</div>}>
            <MapView
              shops={shops}
              landmarks={landmarks.data ?? []}
              is3D={is3D}
              theme={theme}
              route={selectedShop && routeVisible ? (route.data ?? null) : null}
              selectedShop={selectedShop}
              selectedInfo={selectedInfo}
              detailOpen={!!selectedId}
              zones={zones.data ?? []}
              campus={campus.data ?? null}
              activeZones={filters.zone}
              showZones={showZones}
              hoveredShopId={hoveredShopId ?? undefined}
              onSelect={selectShop}
              onUnavailable={handleUnavailable}
            />
            <div className="map-toggles" role="group" aria-label="地圖顯示">
              <button type="button" className="map-toggle" onClick={requestMapReset} title="回到北商">
                <Home size={15} /> 北商
              </button>
              <button type="button" className="map-toggle" onClick={toggle3D} aria-pressed={is3D} title="切換 2D／3D 視角">
                <Box size={15} /> {is3D ? '3D' : '2D'}
              </button>
              <button type="button" className="map-toggle" onClick={toggleZones} aria-pressed={showZones} title="顯示或隱藏 A–E 區域範圍">
                <Layers size={15} /> 區域
              </button>
              {selectedShop && route.data && (
                <button type="button" className="map-toggle" aria-pressed={routeVisible} onClick={() => setRouteVisible((visible) => !visible)} title={routeVisible ? '隱藏步行路線' : '顯示步行路線'}>
                  <RouteOff size={15} /> 路線
                </button>
              )}
            </div>
          </Suspense>
          </MapErrorBoundary>
        )}
      </main>
      {/* 左側欄與店家資訊面板的邊緣折射（styles.css 的液態玻璃區塊） */}
      <LiquidEdgeFilter selector=".side-panel" id="liquid-side" radius={24} bezel={glassBezel} scale={100} />
      {selectedId && <LiquidEdgeFilter selector=".detail-panel" id="liquid-detail" radius={24} bezel={glassBezel} scale={100} />}
    </div>
  );
}
