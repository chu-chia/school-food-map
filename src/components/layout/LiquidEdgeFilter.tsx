import { useEffect, useState } from 'react';

import { buildEdgeMap } from './liquidGlass';

interface Props {
  /** 要套用折射的面板 */
  selector: string;
  /** SVG 濾鏡 id 前綴 */
  id: string;
  radius: number;
  bezel: number;
  scale: number;
}

interface EdgeMap {
  href: string;
  w: number;
  h: number;
  version: number;
}

// 每張位移圖用不重複的濾鏡 id（例如換主題改了邊寬後重建，id 不能跟舊的相同，否則不會重新套用）
let mapVersion = 0;

/**
 * 依面板實際尺寸產生邊緣折射濾鏡，並把 url(#…) 寫進面板的 --liquid-filter。
 * 只有 Chromium 支援 backdrop-filter 的 SVG 濾鏡；其他瀏覽器由 CSS 的 -webkit-backdrop-filter 退回一般毛玻璃。
 */
export function LiquidEdgeFilter({ selector, id, radius, bezel, scale }: Props) {
  const [map, setMap] = useState<EdgeMap | null>(null);

  useEffect(() => {
    const el = document.querySelector<HTMLElement>(selector);
    if (!el || !('ResizeObserver' in window)) return;
    let frame = 0;
    let key = '';
    const ro = new ResizeObserver(() => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const w = Math.round(el.offsetWidth), h = Math.round(el.offsetHeight);
        // 手機版面板沒有玻璃樣式；隱藏時尺寸是 0
        if (!w || !h || !window.matchMedia('(min-width: 768px)').matches) return;
        const next = `${w}x${h}`;
        if (next === key) return;
        key = next;
        setMap({ href: buildEdgeMap(w, h, radius, bezel), w, h, version: ++mapVersion });
      });
    });
    ro.observe(el);
    return () => {
      cancelAnimationFrame(frame);
      ro.disconnect();
      el.style.removeProperty('--liquid-filter');
    };
  }, [selector, radius, bezel]);

  // 尺寸改變時換新的濾鏡 id，Chromium 才會重新讀取位移圖
  const filterId = map ? `${id}-${map.version}` : null;
  useEffect(() => {
    if (filterId) document.querySelector<HTMLElement>(selector)?.style.setProperty('--liquid-filter', `url(#${filterId})`);
  }, [selector, filterId]);

  if (!map || !filterId) return null;
  return (
    <svg className="liquid-glass-filter" width="0" height="0" aria-hidden="true" focusable="false">
      <filter id={filterId} x="0" y="0" width="100%" height="100%" colorInterpolationFilters="sRGB">
        <feImage href={map.href} x="0" y="0" width={map.w} height={map.h} preserveAspectRatio="none" result="map" />
        <feDisplacementMap in="SourceGraphic" in2="map" scale={scale} xChannelSelector="R" yChannelSelector="G" />
      </filter>
    </svg>
  );
}
