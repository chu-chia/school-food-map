import { PRICE_TIERS, SHOP_TAGS, SHOP_TYPES, SORT_KEYS, ZONE_IDS, type Filters, type LatLng, type ShopQuery } from './types';

// 網址狀態規格見開發文件 §6.5：
// 未知值忽略、重複值去重、陣列依固定順序、預設值不寫入網址

export const DEFAULT_FILTERS: Filters = {
  price: [],
  zone: [],
  types: [],
  tags: [],
  q: '',
  open: false,
  pick: false,
  sort: 'walk',
};

/** 取出合法值並依 allowed 的順序排列（同時完成去重） */
function pickList<T extends string>(raw: string | null, allowed: readonly T[]): T[] {
  if (!raw) return [];
  const given = new Set(raw.split(',').map((s) => s.trim()));
  return allowed.filter((v) => given.has(v));
}

function pickOne<T extends string>(raw: string | null, allowed: readonly T[]): T | null {
  return raw && (allowed as readonly string[]).includes(raw) ? (raw as T) : null;
}

export function parseFilters(params: URLSearchParams): Filters {
  return {
    price: pickList(params.get('price'), PRICE_TIERS),
    zone: pickList(params.get('zone'), ZONE_IDS),
    types: pickList(params.get('types'), SHOP_TYPES),
    tags: pickList(params.get('tags'), SHOP_TAGS),
    // 以字元（code point）計算，避免把 emoji 切成半個
    q: Array.from(params.get('q') ?? '').slice(0, 50).join(''),
    open: params.get('open') === '1',
    pick: params.get('pick') === '1',
    sort: pickOne(params.get('sort'), SORT_KEYS) ?? DEFAULT_FILTERS.sort,
  };
}

export function serializeFilters(filters: Filters): URLSearchParams {
  const params = new URLSearchParams();
  const f = parseFilters(toRawParams(filters)); // 經過同一套正規化
  if (f.price.length) params.set('price', f.price.join(','));
  if (f.zone.length) params.set('zone', f.zone.join(','));
  if (f.types.length) params.set('types', f.types.join(','));
  if (f.tags.length) params.set('tags', f.tags.join(','));
  if (filters.q.trim()) params.set('q', filters.q.trim());
  if (f.open) params.set('open', '1');
  if (f.pick) params.set('pick', '1');
  if (f.sort !== DEFAULT_FILTERS.sort) params.set('sort', f.sort);
  return params;
}

function toRawParams(filters: Filters): URLSearchParams {
  const p = new URLSearchParams();
  p.set('price', filters.price.join(','));
  p.set('zone', filters.zone.join(','));
  p.set('types', filters.types.join(','));
  p.set('tags', filters.tags.join(','));
  if (filters.open) p.set('open', '1');
  if (filters.pick) p.set('pick', '1');
  p.set('sort', filters.sort);
  return p;
}

/** 轉成 Repository 查詢條件；用於 TanStack Query 的 queryKey，順序固定 */
export function toShopQuery(filters: Filters, near?: LatLng): ShopQuery {
  const query: ShopQuery = { sort: filters.sort };
  // 只有依距離排序時才帶位置，並取到小數 4 位（約 10 公尺），避免定位微幅變動就重新查詢
  if (filters.sort === 'distance' && near) {
    query.near = { lat: Math.round(near.lat * 1e4) / 1e4, lng: Math.round(near.lng * 1e4) / 1e4 };
  }
  const f = parseFilters(toRawParams(filters));
  if (f.price.length) query.price = f.price;
  if (f.zone.length) query.zone = f.zone;
  if (f.types.length) query.types = f.types;
  if (f.tags.length) query.tags = f.tags;
  if (filters.q.trim()) query.q = filters.q.trim();
  return query;
}

export const hasActiveFilters = (filters: Filters) =>
  serializeFilters({ ...filters, sort: DEFAULT_FILTERS.sort }).toString() !== '';
