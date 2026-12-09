import { Moon, Sun } from 'lucide-react';

import { useUiStore } from '../../store/uiStore';

/** 亮／暗切換，只顯示圖示（O-1） */
export function ThemeToggle() {
  const theme = useUiStore((s) => s.theme);
  const toggle = useUiStore((s) => s.toggleTheme);
  const label = theme === 'dark' ? '切換成亮色' : '切換成暗色';
  return (
    <button type="button" className="icon-button" onClick={toggle} aria-label={label} title={label}>
      {theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
    </button>
  );
}
