import { Ellipsis, FerrisWheel, Info, Lightbulb, Map as MapIcon, Utensils } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router';

import { useUiStore } from '../../store/uiStore';
import { ThemeToggle } from './ThemeToggle';

/** 次要頁面收在右上角選單裡 */
function MoreMenu() {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const location = useLocation();

  useEffect(() => setOpen(false), [location.pathname]);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('pointerdown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return (
    <div className="menu" ref={ref}>
      <button
        type="button"
        className="icon-button"
        aria-label="更多"
        title="更多"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
      >
        <Ellipsis size={18} />
      </button>
      {open && (
        <div className="menu-popover" role="menu">
          <Link role="menuitem" to="/tips">
            <Lightbulb size={16} /> 學生小撇步
          </Link>
          <Link role="menuitem" to="/about">
            <Info size={16} /> 關於本專案
          </Link>
        </div>
      )}
    </div>
  );
}

export function TopBar() {
  const { pathname } = useLocation();
  const lastMapSearch = useUiStore((s) => s.lastMapSearch);
  const onMap = pathname === '/' || pathname.startsWith('/shop/');
  const onWheel = pathname.startsWith('/wheel');

  return (
    <header className="topbar">
      <Link to={{ pathname: '/', search: lastMapSearch }} className="brand" aria-label="北商美食地圖 首頁">
        <span className="brand-mark" aria-hidden="true">
          <Utensils size={16} />
        </span>
        <span className="brand-text">
          北商美食<span className="brand-sub">地圖</span>
        </span>
      </Link>

      <nav className="segmented" aria-label="主要功能">
        <Link to={{ pathname: '/', search: lastMapSearch }} aria-current={onMap ? 'page' : undefined}>
          <MapIcon size={16} /> 地圖
        </Link>
        <Link to="/wheel" aria-current={onWheel ? 'page' : undefined}>
          <FerrisWheel size={16} /> 轉盤
        </Link>
      </nav>

      <div className="topbar-actions">
        <ThemeToggle />
        <MoreMenu />
      </div>
    </header>
  );
}
