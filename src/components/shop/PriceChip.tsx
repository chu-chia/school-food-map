import { priceInfo } from '../../domain/labels';
import type { PriceTier } from '../../domain/types';

/** 價位同時顯示顏色、$ 符號與文字，不只靠顏色辨識 */
export function PriceChip({ price }: { price: PriceTier }) {
  const p = priceInfo[price];
  return (
    <span className="price-chip" style={{ background: p.color }}>
      {p.symbol} {p.label}
    </span>
  );
}
