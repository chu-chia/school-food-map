import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';

import { isPick } from '../content/picks';
import { shopRepo } from '../data';
import { getOpenInfo, isOpenNow } from '../domain/openingHours';
import { toShopQuery } from '../domain/urlState';
import { useUiStore } from '../store/uiStore';
import type { OpenInfo, Shop } from '../domain/types';
import { useFilters } from './useFilters';
import { useNow } from './useNow';

/**
 * 地圖與清單共用的同一份結果：
 * repo.list(query) → 依營業狀態過濾（open=1 時）→ 已排序（開發文件 §6.3）
 */
export function useFilteredShops() {
  const { filters } = useFilters();
  const userLocation = useUiStore((s) => s.userLocation);
  const favorites = useUiStore((s) => s.favorites);
  const showFavorites = useUiStore((s) => s.showFavorites);
  const query = useMemo(() => toShopQuery(filters, userLocation ?? undefined), [filters, userLocation]);
  const now = useNow();

  const result = useQuery({
    queryKey: ['shops', query],
    queryFn: () => shopRepo.list(query),
    staleTime: Infinity,
    placeholderData: (prev) => prev, // 換篩選條件時保留上一份結果，避免清單閃爍
  });

  const openInfo = useMemo(() => {
    const map = new Map<string, OpenInfo>();
    for (const shop of result.data?.items ?? []) map.set(shop.id, getOpenInfo(shop, now));
    return map;
  }, [result.data, now]);

  // 「營業中」「學長精選」「只看收藏」都在前端套用（收藏是個人資料，不寫入網址）
  const shops = useMemo<Shop[]>(() => {
    let items = result.data?.items ?? [];
    if (filters.open) items = items.filter((s) => isOpenNow(openInfo.get(s.id)!.status));
    if (filters.pick) items = items.filter((s) => isPick(s.id));
    if (showFavorites) items = items.filter((s) => favorites.includes(s.id));
    return items;
  }, [result.data, filters.open, filters.pick, openInfo, showFavorites, favorites]);

  return { ...result, shops, openInfo, now };
}

export function useShop(id: string | undefined) {
  return useQuery({
    queryKey: ['shop', id],
    queryFn: () => shopRepo.getById(id!),
    enabled: !!id,
    staleTime: Infinity,
  });
}

export function useZones() {
  return useQuery({ queryKey: ['zones'], queryFn: () => shopRepo.zones(), staleTime: Infinity });
}

export function useCampus() {
  return useQuery({ queryKey: ['campus'], queryFn: () => shopRepo.campus(), staleTime: Infinity });
}

export function useLandmarks() {
  return useQuery({ queryKey: ['landmarks'], queryFn: () => shopRepo.landmarks(), staleTime: Infinity });
}
