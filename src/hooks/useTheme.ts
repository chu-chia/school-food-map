import { useEffect } from 'react';

import { useUiStore, type Theme } from '../store/uiStore';

/** 回傳目前主題，並同步到 <html data-theme>，CSS 依此切換色彩 token */
export function useEffectiveTheme(): Theme {
  const theme = useUiStore((s) => s.theme);
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    document.querySelector('meta[name="color-scheme"]')?.setAttribute('content', theme);
  }, [theme]);
  return theme;
}
