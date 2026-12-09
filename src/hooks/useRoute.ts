import { useQuery } from '@tanstack/react-query';

export type WalkRoute = GeoJSON.Feature<
  GeoJSON.LineString,
  { shopId: string; distanceMeters: number; durationMinutes: number }
>;

/** 讀取預先算好的步行路線（npm run routes:build）；沒有路線檔時回傳 null */
export function useRoute(shopId: string | undefined) {
  return useQuery({
    queryKey: ['route', shopId],
    enabled: !!shopId,
    staleTime: Infinity,
    retry: false,
    queryFn: async (): Promise<WalkRoute | null> => {
      const res = await fetch(`${import.meta.env.BASE_URL}data/routes/${shopId}.geojson`);
      // 開發伺服器對不存在的檔案會回傳 index.html（200），也視為沒有路線
      if (res.status === 404 || res.headers.get('content-type')?.includes('text/html')) return null;
      if (!res.ok) throw new Error(`路線載入失敗（HTTP ${res.status}）`);
      return res.json();
    },
  });
}
