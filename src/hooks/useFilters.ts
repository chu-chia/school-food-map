import { useCallback, useEffect, useMemo } from 'react';
import { useSearchParams } from 'react-router';

import { DEFAULT_FILTERS, parseFilters, serializeFilters } from '../domain/urlState';
import type { Filters } from '../domain/types';

/** 網址是篩選狀態的唯一來源（開發文件 §6.5） */
export function useFilters() {
  const [params, setParams] = useSearchParams();
  const filters = useMemo(() => parseFilters(params), [params]);

  // 網址含無效或未排序的參數時，改寫成正規化後的樣子（例如 ?price=g,x&zone=Z → ?price=g）
  useEffect(() => {
    const normalized = serializeFilters(filters);
    if (normalized.toString() !== params.toString()) setParams(normalized, { replace: true });
  }, [filters, params, setParams]);

  const update = useCallback(
    (patch: Partial<Filters>) => setParams(serializeFilters({ ...filters, ...patch }), { replace: true }),
    [filters, setParams],
  );
  const reset = useCallback(
    () => setParams(serializeFilters({ ...DEFAULT_FILTERS, sort: filters.sort }), { replace: true }),
    [filters.sort, setParams],
  );

  return { filters, update, reset };
}
