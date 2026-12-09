// 型別依開發文件 v2.0 §7.2；代碼常數與 zod schema 共用

export const PRICE_TIERS = ['g', 'y', 'o', 'r'] as const;
export const ZONE_IDS = ['A', 'B', 'C', 'D', 'E'] as const;
export const SHOP_TYPES = ['meal', 'snack', 'breakfast', 'fastfood', 'cafe', 'drink', 'dessert'] as const;
export const SHOP_TAGS = [
  'cash-only', 'credit-card', 'mobile-payment',
  'dine-in', 'takeout-only',
  'power-outlet', 'wifi',
  'queue', 'reservation', 'minimum-charge', 'time-limit',
  'study-friendly', 'group-friendly', 'late-night',
  'vegetarian-friendly', 'michelin', 'student-discount',
] as const;
export const SORT_KEYS = ['walk', 'spend', 'distance'] as const;

export type PriceTier = (typeof PRICE_TIERS)[number];
export type ZoneId = (typeof ZONE_IDS)[number];
export type ShopType = (typeof SHOP_TYPES)[number];
export type ShopTag = (typeof SHOP_TAGS)[number];
export type SortKey = (typeof SORT_KEYS)[number];
export type Weekday = 0 | 1 | 2 | 3 | 4 | 5 | 6; // 0 = 週日

export interface LatLng {
  lat: number;
  lng: number;
}

/** "HH:mm"；close <= open 代表跨日；24 小時營業寫成 00:00–24:00 */
export interface TimeRange {
  open: string;
  close: string;
}

export interface ShopHours {
  status: 'verified' | 'estimated' | 'unknown';
  weekly: Partial<Record<Weekday, TimeRange[]>>; // 缺少的星期 = 固定公休
  monthlyClosures?: { weekday: Weekday; nth: (1 | 2 | 3 | 4 | 5 | -1)[] }[]; // -1 = 最後一個
  exceptions?: { date: string; closed?: boolean; ranges?: TimeRange[]; note?: string }[];
  note?: string;
}

export interface Photo {
  path: string;
  credit: string;
  alt: string;
}

export interface Shop {
  id: string;
  name: string;
  branch?: string;
  types: ShopType[]; // 至少一個，types[0] 為主要類型
  price: PriceTier;
  averageSpend?: number;
  priceNote?: string;
  zone: ZoneId;
  address: string;
  location: LatLng;
  description: string;
  tips?: string[];
  tags: ShopTag[];
  hours: ShopHours;
  status: 'active' | 'temporarily-closed' | 'closed';
  walkMinutes?: number;
  walkMeters?: number;
  photos?: Photo[];
  googlePlaceId?: string;
  updatedAt?: string; // YYYY-MM-DD，實地確認日；沒有代表尚未實地確認
  verifiedBy?: string;
}

export interface Zone {
  id: ZoneId;
  name: string;
  description: string;
  walkText: string;
  polygon: GeoJSON.Polygon;
  /** 區域名稱標示的位置 */
  labelPoint: LatLng;
}

export interface Landmark {
  id: string;
  name: string;
  kind: 'campus' | 'mrt' | 'station' | 'attraction';
  location: LatLng;
}

export interface ShopDataset {
  schemaVersion: number;
  generatedAt: string;
  /** 草稿：資料尚未實地確認，價位為估計值 */
  draft?: boolean;
  shops: Shop[];
}

export type OpenStatus =
  | 'open'
  | 'closing-soon'
  | 'closed'
  | 'day-off'
  | 'hours-unknown'
  | 'temporarily-closed';

export interface OpenInfo {
  status: OpenStatus;
  closesAt?: string; // open / closing-soon 時的打烊時間
  opensAt?: string; // closed 時今天的下一個開店時間
}

/** 網址上的篩選狀態（§6.5）；陣列為空代表不限 */
export interface Filters {
  price: PriceTier[];
  zone: ZoneId[];
  types: ShopType[];
  tags: ShopTag[];
  q: string;
  open: boolean;
  /** 只看學長精選 */
  pick: boolean;
  sort: SortKey;
}

/** 交給 Repository 的查詢條件；open 不在這裡，一律由前端計算（§6.3） */
export interface ShopQuery {
  /** sort = distance 時的起點（使用者位置） */
  near?: LatLng;
  price?: PriceTier[];
  zone?: ZoneId[];
  types?: ShopType[];
  tags?: ShopTag[];
  q?: string;
  sort?: SortKey;
}
