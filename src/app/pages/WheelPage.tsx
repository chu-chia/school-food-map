import { useQuery } from '@tanstack/react-query';
import { Clock, MapPin, Navigation, Shuffle, Sparkles, Star, Upload, X } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router';

import { OpenBadge } from '../../components/shop/OpenBadge';
import { PriceChip } from '../../components/shop/PriceChip';
import { Wheel } from '../../components/wheel/Wheel';
import { shopRepo } from '../../data';
import { PRICE_TIERS, SHOP_TYPES, ZONE_IDS, priceInfo, typeLabels, zoneLabels } from '../../domain/labels';
import { getOpenInfo, isOpenNow } from '../../domain/openingHours';
import type { Shop } from '../../domain/types';
import { MISSIONS, parseWheelCsv, pickCandidates, spinTarget, type WheelItem } from '../../domain/wheel';
import { useNow } from '../../hooks/useNow';
import { useUiStore } from '../../store/uiStore';
import { useWheelStore, type WheelSource } from '../../store/wheelStore';

const toggle = <T,>(list: T[], item: T) => (list.includes(item) ? list.filter((x) => x !== item) : [...list, item]);
const prefersReducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** 最近抽中的時間：剛剛、N 分鐘前、N 小時前，超過一天顯示日期 */
function relativeTime(iso: string, now: Date): string {
  const at = new Date(iso);
  const minutes = Math.floor((now.getTime() - at.getTime()) / 60_000);
  if (minutes < 1) return '剛剛';
  if (minutes < 60) return `${minutes} 分鐘前`;
  if (minutes < 24 * 60) return `${Math.floor(minutes / 60)} 小時前`;
  return at.toLocaleDateString('zh-TW', { month: 'numeric', day: 'numeric' });
}

const SOURCES: { value: WheelSource; label: string }[] = [
  { value: 'filter', label: '依條件' },
  { value: 'favorites', label: '我的收藏' },
  { value: 'import', label: '匯入清單' },
];

const googleMapsUrl = (shop: Shop) =>
  `https://www.google.com/maps/search/?api=1&query=${shop.location.lat},${shop.location.lng}`;

async function celebrate() {
  if (prefersReducedMotion()) return;
  const { default: confetti } = await import('canvas-confetti');
  confetti({ particleCount: 140, spread: 75, origin: { y: 0.55 } });
}

export function WheelPage() {
  useEffect(() => {
    document.title = '今天吃什麼轉盤｜北商美食地圖';
  }, []);

  const w = useWheelStore();
  const favorites = useUiStore((s) => s.favorites);
  const now = useNow();

  const { data, isPending } = useQuery({
    queryKey: ['shops', { sort: 'walk' }],
    queryFn: () => shopRepo.list({ sort: 'walk' }),
  });
  const allShops = useMemo(() => data?.items ?? [], [data]);
  const shopById = useMemo(() => new Map(allShops.map((s) => [s.id, s])), [allShops]);

  // 候選池
  const pool = useMemo<WheelItem[]>(() => {
    if (w.source === 'import') return w.imported?.items ?? [];
    const shops =
      w.source === 'favorites'
        ? allShops.filter((s) => favorites.includes(s.id))
        : allShops.filter(
            (s) =>
              (!w.price.length || w.price.includes(s.price)) &&
              (!w.zone || s.zone === w.zone) &&
              (!w.types.length || s.types.some((t) => w.types.includes(t))) &&
              (!w.openOnly || isOpenNow(getOpenInfo(s, now).status)),
          );
    return shops.map((s) => ({ key: s.id, label: s.name, shopId: s.id }));
    // now 每分鐘更新；營業狀態變化時候選池跟著變
  }, [w.source, w.imported, w.price, w.zone, w.types, w.openOnly, allShops, favorites, now]);

  // 轉盤上的候選：池子內容或格數改變時重抽；按「換一批」也重抽
  const [shuffleSeed, setShuffleSeed] = useState(0);
  const poolKey = pool.map((p) => p.key).join('|');
  // 格數最多到候選的間數；候選變少時自動縮到候選數
  const maxSize = Math.max(2, pool.length);
  const size = Math.min(w.size, maxSize);
  const candidates = useMemo(
    () => pickCandidates(pool, size),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [poolKey, size, shuffleSeed],
  );

  const [rotation, setRotation] = useState(0);
  const [spinning, setSpinning] = useState(false);
  const [result, setResult] = useState<{ item: WheelItem; mission: string } | null>(null);
  const timer = useRef<number>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  const durationMs = prefersReducedMotion() ? 400 : 4200;

  const spin = useCallback(() => {
    if (candidates.length < 2 || spinning) return;
    const index = Math.floor(Math.random() * candidates.length);
    setResult(null);
    setSpinning(true);
    setRotation((r) => spinTarget(r, candidates.length, index));
    timer.current = window.setTimeout(() => {
      const item = candidates[index];
      setSpinning(false);
      setResult({ item, mission: MISSIONS[Math.floor(Math.random() * MISSIONS.length)] });
      w.addHistory({ label: item.label, shopId: item.shopId, url: item.url, at: new Date().toISOString() });
      void celebrate();
    }, durationMs);
  }, [candidates, spinning, durationMs, w]);

  const onImport = async (file: File | undefined) => {
    if (!file) return;
    const items = parseWheelCsv(await file.text());
    w.setImported({ fileName: file.name, items });
    w.setSource('import');
    setResult(null);
  };

  const resultShop = result?.item.shopId ? shopById.get(result.item.shopId) : undefined;

  let emptyMessage: string | null = null;
  if (w.source === 'filter' && !isPending && pool.length < 2)
    emptyMessage = w.openOnly ? '符合條件又營業中的店不到 2 間，試著放寬條件或取消「只抽營業中」。' : '符合條件的店不到 2 間，試著放寬條件。';
  if (w.source === 'favorites' && pool.length < 2) emptyMessage = '收藏至少 2 間店才能轉。到地圖上按店家的 ☆ 收藏吧！';
  if (w.source === 'import' && pool.length < 2)
    emptyMessage = w.imported ? '這個檔案讀不到 2 筆以上的資料，請確認格式。' : '匯入一個 CSV 清單（例如 Google 地圖匯出的「已儲存」清單）。';

  return (
    <div className="wheel-page">
      <section className="wheel-controls card" aria-label="轉盤設定">
        <h1>今天吃什麼？</h1>
        <p className="muted">選好候選來源，轉一下讓轉盤幫你決定。</p>

        <div className="segmented segmented-small" role="tablist" aria-label="候選來源">
          {SOURCES.map((s) => (
            <button
              key={s.value}
              type="button"
              role="tab"
              aria-selected={w.source === s.value}
              onClick={() => w.setSource(s.value)}
            >
              {s.label}
            </button>
          ))}
        </div>

        {w.source === 'filter' && (
          <div className="wheel-criteria">
            <fieldset>
              <legend>價位</legend>
              <div className="price-row">
                {PRICE_TIERS.map((tier) => (
                  <button
                    key={tier}
                    type="button"
                    className="chip price-tile"
                    aria-pressed={w.price.includes(tier)}
                    onClick={() => w.setCriteria({ price: toggle(w.price, tier) })}
                  >
                    <span className="dot" style={{ background: priceInfo[tier].color }}>
                      {priceInfo[tier].symbol}
                    </span>
                    {priceInfo[tier].label}
                  </button>
                ))}
              </div>
            </fieldset>
            <fieldset>
              <legend>區域</legend>
              <div className="chip-row">
                <button type="button" className="chip" aria-pressed={!w.zone} onClick={() => w.setCriteria({ zone: null })}>
                  全部
                </button>
                {ZONE_IDS.map((z) => (
                  <button
                    key={z}
                    type="button"
                    className="chip"
                    aria-pressed={w.zone === z}
                    onClick={() => w.setCriteria({ zone: w.zone === z ? null : z })}
                  >
                    {zoneLabels[z]}
                  </button>
                ))}
              </div>
            </fieldset>
            <fieldset>
              <legend>類型</legend>
              <div className="chip-row">
                {SHOP_TYPES.map((t) => (
                  <button
                    key={t}
                    type="button"
                    className="chip"
                    aria-pressed={w.types.includes(t)}
                    onClick={() => w.setCriteria({ types: toggle(w.types, t) })}
                  >
                    {typeLabels[t]}
                  </button>
                ))}
              </div>
            </fieldset>
            <label className="switch">
              <input type="checkbox" checked={w.openOnly} onChange={(e) => w.setCriteria({ openOnly: e.target.checked })} />
              <span>只抽營業中的店</span>
            </label>
          </div>
        )}

        {w.source === 'favorites' && (
          <p className="source-note">
            <Star size={14} /> 從你收藏的 {favorites.length} 間店中抽選
          </p>
        )}

        {w.source === 'import' && (
          <div className="import-box">
            <label className="upload-button">
              <Upload size={16} />
              {w.imported ? '換一個檔案' : '選擇 CSV 檔'}
              <input type="file" accept=".csv,text/csv" onChange={(e) => onImport(e.target.files?.[0])} />
            </label>
            {w.imported && (
              <p className="muted">
                {w.imported.fileName}：{w.imported.items.length} 筆
              </p>
            )}
            <p className="muted small">格式：第一欄店名、另一欄「網址」。Google 地圖「已儲存」清單匯出的 CSV 可以直接使用；檔案只在你的瀏覽器讀取，不會上傳。</p>
          </div>
        )}

        <div className="wheel-size">
          <label htmlFor="wheel-size">
            轉盤格數 <strong>{pool.length < 2 ? '—' : size}</strong>
            <span className="muted">（候選共 {pool.length} 間）</span>
          </label>
          <input
            id="wheel-size"
            type="range"
            min={2}
            max={maxSize}
            value={size}
            disabled={pool.length < 2 || spinning}
            onChange={(e) => w.setSize(Number(e.target.value))}
          />
          <div className="wheel-size-actions">
            <button
              type="button"
              className="secondary-button"
              onClick={() => {
                setShuffleSeed((n) => n + 1);
                setResult(null);
              }}
              disabled={pool.length <= size || spinning}
              title={pool.length <= size ? '候選已全部放上轉盤' : '從候選中重新挑選'}
            >
              <Shuffle size={15} /> 換一批
            </button>
            <button
              type="button"
              className="secondary-button"
              onClick={() => w.setSize(pool.length)}
              disabled={pool.length < 2 || size === pool.length || spinning}
            >
              全部放上
            </button>
          </div>
        </div>
      </section>

      <section className="wheel-stage" aria-label="轉盤">
        <Wheel
          items={candidates}
          rotation={rotation}
          durationMs={durationMs}
          spinning={spinning}
          onSpin={spin}
          canSpin={candidates.length >= 2}
        />
        <button type="button" className="spin-button" onClick={spin} disabled={candidates.length < 2 || spinning}>
          <Sparkles size={18} /> {spinning ? '轉動中…' : '轉動轉盤'}
        </button>
        {emptyMessage && <p className="muted wheel-empty-message">{emptyMessage}</p>}

        <div className="wheel-result" aria-live="polite">
          {result && (
            <div className="result-card card">
              <p className="result-eyebrow">就決定是你了！</p>
              <h2>{result.item.label}</h2>
              {resultShop && (
                <div className="shop-card-meta">
                  <PriceChip price={resultShop.price} />
                  <span>{resultShop.types.map((t) => typeLabels[t]).join('・')}</span>
                  {resultShop.walkMinutes !== undefined && <span>步行 {resultShop.walkMinutes} 分</span>}
                  <OpenBadge info={getOpenInfo(resultShop, now)} />
                </div>
              )}
              <p className="mission">
                <Sparkles size={14} /> 小任務：{result.mission}
              </p>
              <div className="result-actions">
                {resultShop && (
                  <Link className="primary-button" to={`/shop/${resultShop.id}`}>
                    <MapPin size={16} /> 在地圖上看
                  </Link>
                )}
                {resultShop && (
                  <a className="secondary-button" href={googleMapsUrl(resultShop)} target="_blank" rel="noopener noreferrer">
                    <Navigation size={16} /> 導航
                  </a>
                )}
                {!resultShop && result.item.url && (
                  <a className="primary-button" href={result.item.url} target="_blank" rel="noopener noreferrer">
                    <Navigation size={16} /> 開啟連結
                  </a>
                )}
              </div>
            </div>
          )}
        </div>
      </section>

      <aside className="wheel-history card" aria-label="最近抽中">
        <div className="history-header">
          <h2>
            <Clock size={16} /> 最近抽中
          </h2>
          {w.history.length > 0 && (
            <button type="button" className="icon-button small" onClick={w.clearHistory} aria-label="清除紀錄" title="清除紀錄">
              <X size={14} />
            </button>
          )}
        </div>
        {w.history.length === 0 ? (
          <p className="muted">還沒有紀錄</p>
        ) : (
          <ol className="history-timeline">
            {w.history.map((h, i) => {
              const shop = h.shopId ? shopById.get(h.shopId) : undefined;
              const meta = shop
                ? [priceInfo[shop.price].label, typeLabels[shop.types[0]], zoneLabels[shop.zone]].join(' · ')
                : h.url
                  ? '匯入清單'
                  : null;
              return (
                <li key={h.at} data-latest={i === 0}>
                  <span className="history-dot" style={{ background: shop ? priceInfo[shop.price].color : undefined }} aria-hidden="true" />
                  <div className="history-body">
                    {shop ? (
                      <Link className="history-name" to={`/shop/${shop.id}`}>
                        {h.label}
                      </Link>
                    ) : h.url ? (
                      <a className="history-name" href={h.url} target="_blank" rel="noopener noreferrer">
                        {h.label}
                      </a>
                    ) : (
                      <span className="history-name">{h.label}</span>
                    )}
                    {meta && <span className="history-meta">{meta}</span>}
                  </div>
                  <time dateTime={h.at} title={new Date(h.at).toLocaleString('zh-TW')}>
                    {relativeTime(h.at, now)}
                  </time>
                </li>
              );
            })}
          </ol>
        )}
      </aside>
    </div>
  );
}
