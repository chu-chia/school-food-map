import { useEffect, useState } from 'react';

/** 目前的定位權限；不支援 Permissions API 的瀏覽器回傳 undefined */
export function useGeolocationPermission(enabled: boolean): PermissionState | undefined {
  const [state, setState] = useState<PermissionState>();
  useEffect(() => {
    if (!enabled || !navigator.permissions) return;
    let status: PermissionStatus | undefined;
    const update = () => status && setState(status.state);
    navigator.permissions
      .query({ name: 'geolocation' })
      .then((s) => {
        status = s;
        update();
        s.addEventListener('change', update);
      })
      .catch(() => undefined);
    return () => status?.removeEventListener('change', update);
  }, [enabled]);
  return state;
}
