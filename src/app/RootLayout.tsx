import { Outlet } from 'react-router';

import { TopBar } from '../components/layout/TopBar';
import { useEffectiveTheme } from '../hooks/useTheme';

/** 所有頁面共用：頂部導覽列與深淺色主題 */
export function RootLayout() {
  useEffectiveTheme();
  return (
    <div className="app">
      {/* Chromium 的液態玻璃折射；其他瀏覽器會由 CSS 自動退回一般毛玻璃 */}
      <svg className="liquid-glass-filter" width="0" height="0" aria-hidden="true" focusable="false">
        <defs>
          <filter id="liquid" x="0" y="0" width="100%" height="100%">
            <feTurbulence type="fractalNoise" baseFrequency="0.008 0.012" numOctaves="2" seed="4" result="noise" />
            <feGaussianBlur in="noise" stdDeviation="2" result="soft" />
            <feDisplacementMap in="SourceGraphic" in2="soft" scale="45" xChannelSelector="R" yChannelSelector="G" />
          </filter>
        </defs>
      </svg>
      <TopBar />
      <div className="app-body">
        <Outlet />
      </div>
    </div>
  );
}
