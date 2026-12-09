import { useEffect, useRef } from 'react';

import { zoneLabels } from '../../domain/labels';
import { ZONE_IDS, type OpenInfo, type Shop } from '../../domain/types';
import { ShopCard } from './ShopCard';

interface Props {
  shops: Shop[];
  openInfo: Map<string, OpenInfo>;
  selectedId?: string;
  onSelect: (id: string) => void;
  onHover?: (id: string | null) => void;
}

/** 依區域分組的卡片列表（S-1）；組內維持目前的排序 */
export function ShopList({ shops, openInfo, selectedId, onSelect, onHover }: Props) {
  const listRef = useRef<HTMLDivElement>(null);

  // 從地圖選取店家時，清單捲動到該卡片
  useEffect(() => {
    if (!selectedId) return;
    listRef.current
      ?.querySelector(`[data-shop-id="${CSS.escape(selectedId)}"]`)
      ?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, [selectedId]);

  return (
    <div ref={listRef} className="shop-list">
      {ZONE_IDS.map((zone) => {
        const inZone = shops.filter((s) => s.zone === zone);
        if (!inZone.length) return null;
        return (
          <section key={zone} aria-labelledby={`zone-${zone}`}>
            <h3 id={`zone-${zone}`} className="zone-heading">
              {zone} {zoneLabels[zone]}・{inZone.length} 間
            </h3>
            <ul>
              {inZone.map((shop) => (
                <ShopCard
                  key={shop.id}
                  shop={shop}
                  info={openInfo.get(shop.id)!}
                  selected={shop.id === selectedId}
                  onSelect={onSelect}
                  onHover={onHover}
                />
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
