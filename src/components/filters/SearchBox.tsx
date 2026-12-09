import { Search, X } from 'lucide-react';
import { useEffect, useState } from 'react';

const DEBOUNCE_MS = 250;

/** 輸入先存在本地狀態，停止輸入 250 ms 後才寫入網址（§6.5） */
export function SearchBox({ value, onChange }: { value: string; onChange: (q: string) => void }) {
  const [text, setText] = useState(value);

  // 網址被外部改變（清除篩選、上一頁）時同步回輸入框
  useEffect(() => setText(value), [value]);

  useEffect(() => {
    if (text === value) return;
    const id = window.setTimeout(() => onChange(text), DEBOUNCE_MS);
    return () => window.clearTimeout(id);
  }, [text, value, onChange]);

  return (
    <div className="search-box">
      <Search size={16} aria-hidden="true" />
      <input
        type="search"
        placeholder="搜尋店名、類型、標籤…"
        aria-label="搜尋店家"
        value={text}
        maxLength={50}
        onChange={(e) => setText(e.target.value)}
      />
      {text && (
        <button
          type="button"
          className="search-clear"
          aria-label="清除搜尋"
          onClick={() => {
            setText('');
            onChange('');
          }}
        >
          <X size={14} />
        </button>
      )}
    </div>
  );
}
