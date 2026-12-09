import { typeLabels } from '../../domain/labels';
import type { OpenInfo, Shop } from '../../domain/types';
import { useUiStore } from '../../store/uiStore';
import { formatDistanceFrom } from './distance';
import { FavoriteButton } from './FavoriteButton';
import { OpenBadge } from './OpenBadge';
import { PickBadge } from './PickBadge';
import { PriceChip } from './PriceChip';

interface Props {
  shop: Shop;
  info: OpenInfo;
  selected: boolean;
  onSelect: (id: string) => void;
  onHover?: (id: string | null) => void;
}

export function ShopCard({ shop, info, selected, onSelect, onHover }: Props) {
  const userLocation = useUiStore((s) => s.userLocation);
  const distance = formatDistanceFrom(userLocation, shop.location);
  return (
    <li className="shop-card-item">
      <button
        type="button"
        className="shop-card"
        aria-current={selected || undefined}
        data-shop-id={shop.id}
        onClick={() => onSelect(shop.id)}
        onPointerEnter={() => onHover?.(shop.id)}
        onPointerLeave={() => onHover?.(null)}
        onFocus={() => onHover?.(shop.id)}
        onBlur={() => onHover?.(null)}
      >
        <span className="shop-card-title">
          {shop.name}
          {shop.branch && <small> {shop.branch}</small>}
        </span>
        <span className="shop-card-meta">
          <PriceChip price={shop.price} />
          <span>{shop.types.map((t) => typeLabels[t]).join('・')}</span>
          {shop.walkMinutes !== undefined && <span>步行 {shop.walkMinutes} 分</span>}
          {distance && <span>{distance}</span>}
        </span>
        <span className="shop-card-badges">
          <OpenBadge info={info} />
          <PickBadge shopId={shop.id} />
        </span>
      </button>
      {/* 收藏按鈕與卡片分開，按鈕不可巢狀 */}
      <FavoriteButton shopId={shop.id} name={shop.name} />
    </li>
  );
}
