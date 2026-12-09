import { distanceMeters } from './geo';
import { priceInfo, tagLabels, typeLabels, zoneLabels } from './labels';
import type { LatLng, Shop, ShopQuery, SortKey } from './types';

// 查詢語意見開發文件 §8.2：同一參數內 OR、不同參數間 AND、tags 例外採 AND

const normalizeText = (s: string) => s.normalize('NFKC').toLowerCase().trim();

function matchesKeyword(shop: Shop, q: string): boolean {
  const haystack = [
    shop.name,
    shop.branch,
    shop.description,
    shop.address,
    zoneLabels[shop.zone],
    ...shop.types.map((t) => typeLabels[t]),
    ...shop.tags.map((t) => tagLabels[t]),
  ]
    .filter(Boolean)
    .map((s) => normalizeText(s!))
    .join('\n');
  // 以空白分隔的多個關鍵字須全部符合
  return normalizeText(q)
    .split(/\s+/)
    .every((word) => haystack.includes(word));
}

export function filterShops(shops: Shop[], query: ShopQuery): Shop[] {
  return shops.filter((shop) => {
    if (shop.status === 'closed') return false;
    if (query.price?.length && !query.price.includes(shop.price)) return false;
    if (query.zone?.length && !query.zone.includes(shop.zone)) return false;
    if (query.types?.length && !shop.types.some((t) => query.types!.includes(t))) return false;
    if (query.tags?.length && !query.tags.every((t) => shop.tags.includes(t))) return false;
    if (query.q?.trim() && !matchesKeyword(shop, query.q)) return false;
    return true;
  });
}

const collator = new Intl.Collator('zh-Hant-TW');

// 沒有平均花費時，以價位區間的下限估計
const spendOf = (shop: Shop) => shop.averageSpend ?? priceInfo[shop.price].min;

/** 主排序鍵相同時依 zone、name、branch、id 排序，確保順序固定（連鎖店同名同區也一樣） */
export function sortShops(shops: Shop[], sort: SortKey = 'walk', origin?: LatLng): Shop[] {
  const key: (s: Shop) => number =
    sort === 'spend'
      ? spendOf
      : sort === 'distance' && origin
        ? (s) => distanceMeters(origin, s.location)
        : (s) => s.walkMinutes ?? Number.POSITIVE_INFINITY;

  return [...shops].sort(
    (a, b) =>
      key(a) - key(b) ||
      a.zone.localeCompare(b.zone) ||
      collator.compare(a.name, b.name) ||
      collator.compare(a.branch ?? '', b.branch ?? '') ||
      (a.id < b.id ? -1 : a.id > b.id ? 1 : 0),
  );
}
