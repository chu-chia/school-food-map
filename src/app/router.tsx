import { lazy, Suspense, type ReactNode } from 'react';
import { createBrowserRouter } from 'react-router';

import { MapPage } from './MapPage';
import { RootLayout } from './RootLayout';

const AboutPage = lazy(() => import('./pages/AboutPage').then((m) => ({ default: m.AboutPage })));
const TipsPage = lazy(() => import('./pages/TipsPage').then((m) => ({ default: m.TipsPage })));
const WheelPage = lazy(() => import('./pages/WheelPage').then((m) => ({ default: m.WheelPage })));
const deferred = (page: ReactNode) => <Suspense fallback={<p className="page-loading" role="status">頁面載入中…</p>}>{page}</Suspense>;

// 部署到 GitLab Pages 子路徑時，basename 跟著 Vite 的 base 走（§15）
const basename = import.meta.env.BASE_URL.replace(/\/$/, '') || '/';

export const router = createBrowserRouter(
  [
    {
      element: <RootLayout />,
      children: [
        // "/" 與 "/shop/:id" 共用同一個 MapPage，切換店家時地圖不會重新建立
        { path: '/', element: <MapPage />, children: [{ index: true, element: <></> }, { path: 'shop/:id', element: <></> }] },
        { path: '/wheel', element: deferred(<WheelPage />) },
        { path: '/tips', element: deferred(<TipsPage />) },
        { path: '/about', element: deferred(<AboutPage />) },
        { path: '*', element: <MapPage /> },
      ],
    },
  ],
  { basename },
);
