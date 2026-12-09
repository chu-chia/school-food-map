import { create } from 'zustand';

import type { PriceTier, ShopType, ZoneId } from '../domain/types';
import type { WheelItem } from '../domain/wheel';

// 轉盤頁的狀態；只有「最近抽中」存在瀏覽器（localStorage），其他重新整理後回到預設

const HISTORY_KEY = 'food-map:wheel-history';
const HISTORY_LIMIT = 10;

export type WheelSource = 'filter' | 'favorites' | 'import';

export interface WheelHistoryEntry {
  label: string;
  shopId?: string;
  url?: string;
  at: string; // ISO 時間
}

function loadHistory(): WheelHistoryEntry[] {
  try {
    const parsed = JSON.parse(localStorage.getItem(HISTORY_KEY) ?? '[]');
    return Array.isArray(parsed) ? parsed.slice(0, HISTORY_LIMIT) : [];
  } catch {
    return [];
  }
}

interface WheelState {
  source: WheelSource;
  setSource: (s: WheelSource) => void;

  price: PriceTier[];
  zone: ZoneId | null;
  types: ShopType[];
  openOnly: boolean;
  setCriteria: (patch: Partial<Pick<WheelState, 'price' | 'zone' | 'types' | 'openOnly'>>) => void;

  /** 轉盤上放幾格 */
  size: number;
  setSize: (n: number) => void;

  imported: { fileName: string; items: WheelItem[] } | null;
  setImported: (v: WheelState['imported']) => void;

  history: WheelHistoryEntry[];
  addHistory: (e: WheelHistoryEntry) => void;
  clearHistory: () => void;
}

export const useWheelStore = create<WheelState>((set, get) => ({
  source: 'filter',
  setSource: (source) => set({ source }),

  price: [],
  zone: null,
  types: [],
  openOnly: true,
  setCriteria: (patch) => set(patch),

  size: 8,
  setSize: (size) => set({ size }),

  imported: null,
  setImported: (imported) => set({ imported }),

  history: loadHistory(),
  addHistory: (entry) => {
    const history = [entry, ...get().history].slice(0, HISTORY_LIMIT);
    try {
      localStorage.setItem(HISTORY_KEY, JSON.stringify(history));
    } catch {
      // 忽略
    }
    set({ history });
  },
  clearHistory: () => {
    try {
      localStorage.removeItem(HISTORY_KEY);
    } catch {
      // 忽略
    }
    set({ history: [] });
  },
}));
