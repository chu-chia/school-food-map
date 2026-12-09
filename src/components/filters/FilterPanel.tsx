import { Award, Check, ChevronDown, PanelLeftClose, SlidersHorizontal, Star } from 'lucide-react';
import type { Ref, SyntheticEvent } from 'react';

import { PICKS } from '../../content/picks';
import { PRICE_TIERS, SHOP_TYPES, ZONE_IDS, priceInfo, tagGroups, tagLabels, typeLabels, zoneLabels } from '../../domain/labels';
import { hasActiveFilters } from '../../domain/urlState';
import type { Filters, SortKey } from '../../domain/types';
import { useGeolocationPermission } from '../../hooks/useGeolocationPermission';
import { useUiStore } from '../../store/uiStore';
import { SearchBox } from './SearchBox';

interface Props {
  filters: Filters;
  update: (patch: Partial<Filters>) => void;
  reset: () => void;
  onCollapse?: () => void;
  collapseButtonRef?: Ref<HTMLButtonElement>;
}

const toggle = <T,>(list: T[], item: T) => (list.includes(item) ? list.filter((x) => x !== item) : [...list, item]);

/** 目前條件的文字摘要，給空狀態顯示 */
/** 價位與區域下拉一次只開一個：打開其中一個時關掉另一個 */
function closeOtherDropdowns(e: SyntheticEvent<HTMLDetailsElement>) {
  const current = e.currentTarget;
  if (!current.open) return;
  current
    .closest('.filters')
    ?.querySelectorAll<HTMLDetailsElement>('details.price-dropdown[open]')
    .forEach((d) => d !== current && (d.open = false));
}

export function filterSummary(f: Filters): string[] {
  return [
    ...f.price.map((p) => priceInfo[p].label),
    ...f.zone.map((zone) => zoneLabels[zone]),
    ...f.types.map((t) => typeLabels[t]),
    ...f.tags.map((t) => tagLabels[t]),
    ...(f.q ? [`「${f.q}」`] : []),
    ...(f.open ? ['營業中'] : []),
    ...(f.pick ? ['學長精選'] : []),
  ];
}

const activeFilterCount = (f: Filters, favorites: boolean) =>
  f.price.length + f.zone.length + f.types.length + f.tags.length + (f.q ? 1 : 0) + (f.open ? 1 : 0) + (f.pick ? 1 : 0) + (favorites ? 1 : 0);

/** 搜尋與常用條件：價位、營業中、學長精選、收藏；其餘收進「篩選」 */
export function FilterPanel({ filters, update, reset, onCollapse, collapseButtonRef }: Props) {
  const { favorites, showFavorites, setShowFavorites, filtersOpen, setFiltersOpen } = useUiStore();
  const count = activeFilterCount(filters, showFavorites);
  const priceText = filters.price.length ? filters.price.map((tier) => priceInfo[tier].label).join('、') : '不限';

  return (
    <div className="filters">
      <div className="search-row">
        <SearchBox value={filters.q} onChange={(q) => update({ q })} />
        {onCollapse && (
          <button ref={collapseButtonRef} type="button" className="icon-button desktop-list-collapse" onClick={onCollapse} aria-label="收合店家列表" title="收合店家列表">
            <PanelLeftClose size={18} />
          </button>
        )}
      </div>

      <div className="filter-deck">
      <div className="filter-control-row">
      <details className="price-dropdown" onToggle={closeOtherDropdowns}>
        <summary>
          <span><small>價位</small>{priceText}</span>
          <ChevronDown size={15} aria-hidden="true" />
        </summary>
        <div className="price-dropdown-menu" role="group" aria-label="價位，可複選">
          {PRICE_TIERS.map((tier) => (
            <button
              key={tier}
              type="button"
              className="price-option"
              aria-pressed={filters.price.includes(tier)}
              onClick={() => update({ price: toggle(filters.price, tier) })}
            >
              <span className="dot" style={{ background: priceInfo[tier].color }}>{priceInfo[tier].symbol}</span>
              <span>{priceInfo[tier].label}<small>{priceInfo[tier].range}</small></span>
            </button>
          ))}
        </div>
      </details>

      <details className="price-dropdown zone-dropdown" onToggle={closeOtherDropdowns}>
        <summary>
          <span><small>區域</small>{filters.zone.length ? `${filters.zone.length} 個` : '全部'}</span>
          <ChevronDown size={15} aria-hidden="true" />
        </summary>
        <div className="price-dropdown-menu zone-dropdown-menu" role="group" aria-label="區域，可複選">
          {ZONE_IDS.map((zone) => (
            <button key={zone} type="button" className="zone-chip" aria-pressed={filters.zone.includes(zone)} onClick={() => update({ zone: toggle(filters.zone, zone) })}>
              <strong>{zone}</strong>
              <span>{zoneLabels[zone]}</span>
              <Check className="zone-check" size={16} aria-hidden="true" />
            </button>
          ))}
        </div>
      </details>

      <button
        type="button"
        className="chip chip-strong advanced-trigger"
        aria-expanded={filtersOpen}
        aria-controls="advanced-filters"
        onClick={() => setFiltersOpen(!filtersOpen)}
      >
        <SlidersHorizontal size={14} />
        篩選
        {count > 0 && <span className="count-badge" aria-label={`已套用 ${count} 個條件`}>{count}</span>}
      </button>
      </div>

      <div className="quick-filters quick-toggles quick-status" role="group" aria-label="其他條件">
        <button type="button" className="chip" aria-pressed={filters.open} onClick={() => update({ open: !filters.open })}>
          <span className="status-dot" aria-hidden="true" />
          營業中
        </button>
        {/* 名單還是空的時候不顯示，避免按了永遠沒有結果 */}
        {PICKS.length > 0 && (
          <button type="button" className="chip" aria-pressed={filters.pick} onClick={() => update({ pick: !filters.pick })}>
            <Award size={14} />
            學長精選
          </button>
        )}
        <button type="button" className="chip" aria-pressed={showFavorites} onClick={() => setShowFavorites(!showFavorites)}>
          <Star size={14} fill={showFavorites ? 'currentColor' : 'none'} />
          收藏{favorites.length > 0 && ` ${favorites.length}`}
        </button>
      </div>
      </div>

      {filtersOpen && (
        <div id="advanced-filters" className="advanced-filters">
          <fieldset>
            <legend>類型</legend>
            <div className="chip-row">
              {SHOP_TYPES.map((type) => (
                <button
                  key={type}
                  type="button"
                  className="chip"
                  aria-pressed={filters.types.includes(type)}
                  onClick={() => update({ types: toggle(filters.types, type) })}
                >
                  {typeLabels[type]}
                </button>
              ))}
            </div>
          </fieldset>

          <fieldset>
            <legend>
              標籤 <small>（勾選多個時須全部符合）</small>
            </legend>
            {tagGroups.map((group) => (
              <div key={group.label} className="chip-row" role="group" aria-label={group.label}>
                {group.tags.map((tag) => (
                  <button
                    key={tag}
                    type="button"
                    className="chip chip-small"
                    aria-pressed={filters.tags.includes(tag)}
                    onClick={() => update({ tags: toggle(filters.tags, tag) })}
                  >
                    {tagLabels[tag]}
                  </button>
                ))}
              </div>
            ))}
          </fieldset>

          <div className="advanced-actions">
            {(hasActiveFilters(filters) || showFavorites) && (
              <button type="button" className="link-button" onClick={() => { reset(); setShowFavorites(false); }}>
                清除全部條件
              </button>
            )}
            <button type="button" className="primary-button" onClick={() => setFiltersOpen(false)}>
              完成
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

const sortOptions: { value: SortKey; label: string }[] = [
  { value: 'walk', label: '步行最近' },
  { value: 'spend', label: '價格最低' },
  { value: 'distance', label: '離我最近' },
];

/** 清單上方：筆數、排序、定位提示 */
export function ListHeader({
  count,
  loading,
  filters,
  update,
}: {
  count: number;
  loading: boolean;
  filters: Filters;
  update: (patch: Partial<Filters>) => void;
}) {
  const { userLocation, locationMessage } = useUiStore();
  const wantsDistance = filters.sort === 'distance' && !userLocation;
  const permission = useGeolocationPermission(wantsDistance);

  return (
    <div className="list-header">
      <div className="list-header-row">
        <p className="result-count" aria-live="polite" aria-atomic="true">
          {loading ? '載入中…' : (
            <>
              <strong>{count}</strong> 間店家
            </>
          )}
        </p>
        <label className="sort">
          <span className="visually-hidden">排序</span>
          <select value={filters.sort} onChange={(e) => update({ sort: e.target.value as SortKey })}>
            {sortOptions.map((o) => (
              <option key={o.value} value={o.value} disabled={o.value === 'distance' && !userLocation}>
                {o.label}
                {o.value === 'distance' && !userLocation ? '（需定位）' : ''}
              </option>
            ))}
          </select>
        </label>
      </div>
      {locationMessage && <p className="muted location-message">{locationMessage}</p>}
      {wantsDistance && !locationMessage && (
        <p className="muted location-message">
          {permission === 'denied'
            ? '定位權限已被封鎖：請在瀏覽器的網站設定中允許定位。目前先依步行時間排序。'
            : '請按地圖右下角的定位按鈕取得位置，目前先依步行時間排序。'}
        </p>
      )}
    </div>
  );
}
