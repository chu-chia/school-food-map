import { useEffect, useState } from 'react';

/** 每隔 intervalMs 更新一次目前時間，讓營業狀態自動刷新 */
export function useNow(intervalMs = 60_000): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), intervalMs);
    return () => window.clearInterval(id);
  }, [intervalMs]);
  return now;
}
