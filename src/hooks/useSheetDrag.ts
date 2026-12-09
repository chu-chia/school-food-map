import { useCallback, useEffect, useRef } from 'react';

// 手機底部面板的拖曳：手指往上拉展開、往下拉收合；放開時依速度或位置決定停在哪一段。
// 面板平常的位置由 CSS 決定（展開＝translateY(0)，收合＝往下移到只露出 peek 高度），
// 拖曳期間暫時用行內樣式跟著手指移動，放開後交回 CSS 並以轉場動畫停好。

const isMobile = () => window.matchMedia('(max-width: 767px)').matches;
/** 這些元素上按下時不開始拖曳，讓它們維持原本的點擊行為 */
const INTERACTIVE = 'a, input, select, textarea, label, button:not([data-sheet-toggle])';
const TAP_SLOP = 6; // 移動少於幾像素視為點擊
const FLICK_SPEED = 0.45; // 每毫秒幾像素以上視為快速滑動

interface Options {
  open: boolean;
  setOpen: (open: boolean) => void;
  /** 收合時露出的高度（像素）；參數是面板元素 */
  peek: (el: HTMLElement) => number;
  /** 點一下（沒有拖曳）時要做的事；預設為切換展開／收合 */
  onTap?: () => void;
  /** 回傳 false 表示這次按下不處理（例如展開時只允許從把手拖曳） */
  canStart?: (target: HTMLElement) => boolean;
  /**
   * 面板裡可捲動的內容區（CSS 選擇器）。展開時在這裡往下拉：內容已在最頂端就改成拖曳面板收合，
   * 否則照常捲動。原生捲動會搶走 pointer 事件，所以這段用 touch 事件並在接手拖曳後 preventDefault。
   */
  scrollArea?: string;
}

export function useSheetDrag<T extends HTMLElement>({ open, setOpen, peek, onTap, canStart, scrollArea }: Options) {
  const ref = useRef<T>(null);
  // 拖曳結束後瀏覽器仍會送出 click，用這個旗標略過一次
  const suppressClick = useRef(false);
  // 給 touch 監聽器讀最新的狀態（監聽器只註冊一次）
  const latest = useRef({ open, setOpen, scrollArea, peek });
  latest.current = { open, setOpen, scrollArea, peek };

  useEffect(() => {
    let state: 'idle' | 'pending' | 'dragging' = 'idle';
    let scroller: HTMLElement | null = null;
    let startY = 0;
    let offset = 0;
    let closedOffset = 0;
    let lastY = 0;
    let lastT = 0;
    let speed = 0;

    const start = (e: TouchEvent) => {
      state = 'idle';
      const el = ref.current;
      const { open: isOpen, scrollArea: area } = latest.current;
      const target = e.target as HTMLElement;
      if (!el || !area || !isOpen || !isMobile() || e.touches.length !== 1 || !el.contains(target)) return;
      scroller = target.closest<HTMLElement>(area);
      if (!scroller || !el.contains(scroller)) return;
      state = 'pending';
      startY = lastY = e.touches[0].clientY;
      lastT = performance.now();
      speed = 0;
      offset = 0;
    };

    const move = (e: TouchEvent) => {
      if (state === 'idle') return;
      const el = ref.current!;
      const y = e.touches[0].clientY;
      const dy = y - startY;
      if (state === 'pending') {
        // 往下拉而且內容已在最頂端才接手；其他情況交給原生捲動
        if (dy < 0 || !scroller || scroller.scrollTop > 0) {
          state = 'idle';
          return;
        }
        // 還沒超過點擊範圍也先攔下，避免瀏覽器先把這次手勢當成捲動
        e.preventDefault();
        if (dy < TAP_SLOP) return;
        state = 'dragging';
        closedOffset = Math.max(0, el.offsetHeight - latest.current.peek(el));
        startY = y; // 從接手的位置開始算，面板不會突然跳一段
      }
      e.preventDefault();
      const now = performance.now();
      speed = (y - lastY) / Math.max(1, now - lastT);
      lastY = y;
      lastT = now;
      offset = Math.min(closedOffset, Math.max(0, y - startY));
      el.style.transition = 'none';
      el.style.transform = `translateY(${offset}px)`;
    };

    const end = () => {
      if (state !== 'dragging') {
        state = 'idle';
        return;
      }
      state = 'idle';
      const el = ref.current!;
      el.style.transition = '';
      el.style.transform = '';
      suppressClick.current = true;
      window.setTimeout(() => (suppressClick.current = false), 0);
      // 拉超過 90px 或快速往下滑就收合，否則彈回展開
      const close = speed > FLICK_SPEED || offset > 90;
      if (close) latest.current.setOpen(false);
    };

    window.addEventListener('touchstart', start, { passive: true });
    window.addEventListener('touchmove', move, { passive: false });
    window.addEventListener('touchend', end);
    window.addEventListener('touchcancel', end);
    return () => {
      window.removeEventListener('touchstart', start);
      window.removeEventListener('touchmove', move);
      window.removeEventListener('touchend', end);
      window.removeEventListener('touchcancel', end);
    };
  }, []);

  const onPointerDown = useCallback(
    (e: React.PointerEvent) => {
      const el = ref.current;
      const target = e.target as HTMLElement;
      if (!el || !isMobile() || e.button !== 0) return;
      if (target.closest(INTERACTIVE) || (canStart && !canStart(target))) return;

      const closedOffset = Math.max(0, el.offsetHeight - peek(el));
      const startOffset = open ? 0 : closedOffset;
      const startY = e.clientY;
      let offset = startOffset;
      let dragging = false;
      let lastY = startY;
      let lastT = performance.now();
      let speed = 0;

      const move = (ev: PointerEvent) => {
        const dy = ev.clientY - startY;
        if (!dragging && Math.abs(dy) < TAP_SLOP) return;
        dragging = true;
        const now = performance.now();
        speed = (ev.clientY - lastY) / Math.max(1, now - lastT);
        lastY = ev.clientY;
        lastT = now;
        offset = Math.min(closedOffset, Math.max(0, startOffset + dy));
        el.style.transition = 'none';
        el.style.transform = `translateY(${offset}px)`;
      };

      const up = () => {
        window.removeEventListener('pointermove', move);
        window.removeEventListener('pointerup', up);
        window.removeEventListener('pointercancel', up);
        el.style.transition = '';
        el.style.transform = '';
        if (!dragging) {
          if (target.closest('[data-sheet-toggle]')) return; // 把手按鈕自己的 onClick 會處理
          (onTap ?? (() => setOpen(!open)))();
          return;
        }
        suppressClick.current = true;
        window.setTimeout(() => (suppressClick.current = false), 0);
        const next = speed < -FLICK_SPEED ? true : speed > FLICK_SPEED ? false : offset < closedOffset / 2;
        setOpen(next);
      };

      window.addEventListener('pointermove', move);
      window.addEventListener('pointerup', up);
      window.addEventListener('pointercancel', up);
    },
    [open, setOpen, peek, onTap, canStart],
  );

  /** 給把手按鈕用：拖曳後放開時略過 click */
  const guardClick = useCallback((fn: () => void) => () => {
    if (!suppressClick.current) fn();
  }, []);

  return { ref, onPointerDown, guardClick };
}
