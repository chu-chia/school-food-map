import { create } from 'zustand';

import type { LatLng } from '../domain/types';

// Zustand 只放 UI 狀態；篩選條件在網址（開發文件 §5）
// 存在 localStorage 的只有個人偏好（2D/3D、主題、收藏），讀寫失敗時照常運作

const MODE_KEY = 'food-map:3d';
const THEME_KEY = 'food-map:theme';
const FAVORITES_KEY = 'food-map:favorites';

function load(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function save(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    // 私密瀏覽或停用儲存時忽略
  }
}

/** 使用者選過就沿用；否則手機預設 2D、桌機預設 3D（§11.6） */
function initial3D(): boolean {
  const saved = load(MODE_KEY);
  if (saved !== null) return saved === '1';
  const deviceMemory = (navigator as Navigator & { deviceMemory?: number }).deviceMemory;
  const lowPower = (deviceMemory !== undefined && deviceMemory <= 4) || navigator.hardwareConcurrency <= 4;
  return !lowPower && !window.matchMedia('(pointer: coarse) and (max-width: 767px)').matches;
}

export type Theme = 'light' | 'dark';

/** 預設亮色；只有使用者切過深色才記住（舊版存的「跟隨系統」視為亮色） */
function initialTheme(): Theme {
  return load(THEME_KEY) === 'dark' ? 'dark' : 'light';
}

function initialFavorites(): string[] {
  try {
    const parsed = JSON.parse(load(FAVORITES_KEY) ?? '[]');
    return Array.isArray(parsed) ? parsed.filter((x) => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

export interface UserLocation extends LatLng {
  accuracy: number;
}

interface UiState {
  is3D: boolean;
  toggle3D: () => void;

  /** 手機版：清單面板是否展開 */
  panelOpen: boolean;
  setPanelOpen: (open: boolean) => void;

  theme: Theme;
  toggleTheme: () => void;

  favorites: string[];
  toggleFavorite: (id: string) => void;
  showFavorites: boolean;
  setShowFavorites: (show: boolean) => void;

  /** 定位只存在記憶體，不寫入網址或 localStorage（§4.5） */
  userLocation: UserLocation | null;
  locationMessage: string | null;
  setUserLocation: (loc: UserLocation | null, message?: string | null) => void;

  /** 「篩選」面板（區域、類型、標籤）是否展開 */
  filtersOpen: boolean;
  setFiltersOpen: (open: boolean) => void;

  /** 地圖頁最後的篩選網址參數；從轉盤或其他頁回到地圖時還原 */
  lastMapSearch: string;
  setLastMapSearch: (search: string) => void;

  /** 地圖上是否顯示 A–E 區域範圍 */
  showZones: boolean;
  toggleZones: () => void;

  /** 每次加一，地圖就把畫面移到目前選取店家的步行路線 */
  fitRouteRequest: number;
  requestFitRoute: () => void;

  /** 回到北商校區的預設視角 */
  resetMapRequest: number;
  requestMapReset: () => void;
}

export const useUiStore = create<UiState>((set, get) => ({
  is3D: initial3D(),
  toggle3D: () => {
    const next = !get().is3D;
    save(MODE_KEY, next ? '1' : '0');
    set({ is3D: next });
  },

  panelOpen: false,
  setPanelOpen: (panelOpen) => set({ panelOpen }),

  theme: initialTheme(),
  toggleTheme: () => {
    const next = get().theme === 'dark' ? 'light' : 'dark';
    save(THEME_KEY, next);
    set({ theme: next });
  },

  favorites: initialFavorites(),
  toggleFavorite: (id) => {
    const favs = get().favorites;
    const next = favs.includes(id) ? favs.filter((x) => x !== id) : [...favs, id];
    save(FAVORITES_KEY, JSON.stringify(next));
    set({ favorites: next });
  },
  showFavorites: false,
  setShowFavorites: (showFavorites) => set({ showFavorites }),

  userLocation: null,
  locationMessage: null,
  setUserLocation: (userLocation, locationMessage = null) => set({ userLocation, locationMessage }),

  filtersOpen: false,
  setFiltersOpen: (filtersOpen) => set({ filtersOpen }),

  lastMapSearch: '',
  setLastMapSearch: (lastMapSearch) => set({ lastMapSearch }),

  showZones: true,
  toggleZones: () => set({ showZones: !get().showZones }),

  fitRouteRequest: 0,
  requestFitRoute: () => set({ fitRouteRequest: get().fitRouteRequest + 1 }),

  resetMapRequest: 0,
  requestMapReset: () => set({ resetMapRequest: get().resetMapRequest + 1 }),
}));
