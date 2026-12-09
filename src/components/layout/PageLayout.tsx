import { ArrowLeft } from 'lucide-react';
import { Link } from 'react-router';

import { useUiStore } from '../../store/uiStore';

/** 學生小撇步、關於等內容頁的版面 */
export function PageLayout({ title, children }: { title: string; children: React.ReactNode }) {
  const lastMapSearch = useUiStore((s) => s.lastMapSearch);
  return (
    <div className="page">
      <main className="page-main">
        <Link className="back-link" to={{ pathname: '/', search: lastMapSearch }}>
          <ArrowLeft size={16} /> 回到地圖
        </Link>
        <h1>{title}</h1>
        {children}
      </main>
    </div>
  );
}
