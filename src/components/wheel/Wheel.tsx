import type { WheelItem } from '../../domain/wheel';

// SVG 轉盤：第 i 格從正上方順時針排列，與 domain/wheel.ts 的角度定義一致

const COLORS = ['#6366f1', '#ec4899', '#f59e0b', '#10b981', '#0ea5e9', '#8b5cf6', '#f43f5e', '#14b8a6', '#f97316', '#3b82f6', '#a855f7', '#84cc16'];
const R = 96;

function slicePath(i: number, count: number): string {
  const arc = (Math.PI * 2) / count;
  const a0 = i * arc - Math.PI / 2;
  const a1 = a0 + arc;
  const p = (a: number) => `${(R * Math.cos(a)).toFixed(3)} ${(R * Math.sin(a)).toFixed(3)}`;
  return `M 0 0 L ${p(a0)} A ${R} ${R} 0 ${arc > Math.PI ? 1 : 0} 1 ${p(a1)} Z`;
}

const shorten = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

interface Props {
  items: WheelItem[];
  rotation: number;
  durationMs: number;
  spinning: boolean;
  onSpin: () => void;
  canSpin: boolean;
}

export function Wheel({ items, rotation, durationMs, spinning, onSpin, canSpin }: Props) {
  const count = items.length;
  const arcDeg = 360 / Math.max(count, 1);
  // 字級依每格的寬度縮放；小到看不清楚（超過約 60 格）就不顯示店名，只看顏色
  const fontSize = Math.min(9, (2 * Math.PI * 62 * 0.55) / Math.max(count, 1));
  const showLabels = fontSize >= 3.5;
  const maxChars = Math.max(4, Math.floor(58 / fontSize));
  // 顏色循環使用；最後一格若和第一格同色（會相鄰），改用另一個顏色
  const colorOf = (i: number) => (i === count - 1 && count > 1 && i % COLORS.length === 0 ? COLORS[5] : COLORS[i % COLORS.length]);
  const names = items.slice(0, 30).map((i) => i.label).join('、') + (count > 30 ? ` 等 ${count} 個` : '');

  return (
    <div className="wheel">
      <div className="wheel-pointer" aria-hidden="true" />
      <svg
        className="wheel-disc"
        viewBox="-100 -100 200 200"
        style={{
          transform: `rotate(${rotation}deg)`,
          transition: spinning ? `transform ${durationMs}ms cubic-bezier(0.12, 0.6, 0.1, 1)` : 'none',
        }}
        role="img"
        aria-label={`轉盤，共 ${count} 個選項：${names}`}
      >
        <circle r="99" className="wheel-rim" />
        {count === 0 ? (
          <circle r={R} className="wheel-empty" />
        ) : (
          items.map((item, i) => (
            <g key={item.key}>
              <path
                d={count === 1 ? `M 0 ${-R} A ${R} ${R} 0 1 1 -0.01 ${-R} Z` : slicePath(i, count)}
                fill={colorOf(i)}
                className={count > 12 ? 'wheel-slice-thin' : undefined}
              />
              {showLabels && (
                <text
                  transform={`rotate(${i * arcDeg + arcDeg / 2 - 90}) translate(86 0)`}
                  textAnchor="end"
                  dominantBaseline="middle"
                  fontSize={fontSize}
                  className="wheel-label"
                >
                  {shorten(item.label, maxChars)}
                </text>
              )}
            </g>
          ))
        )}
      </svg>
      <button type="button" className="wheel-hub" onClick={onSpin} disabled={!canSpin || spinning} aria-label="轉動轉盤">
        {spinning ? '…' : '轉！'}
      </button>
    </div>
  );
}
