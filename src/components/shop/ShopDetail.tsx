import { PanelRightClose } from 'lucide-react';

import { getPick } from '../../content/picks';
import { tagLabels, typeLabels, weekdayLabels, zoneLabels } from '../../domain/labels';
import type { OpenInfo, Shop, Weekday } from '../../domain/types';
import { useRoute } from '../../hooks/useRoute';
import { useUiStore } from '../../store/uiStore';
import { formatDistanceFrom } from './distance';
import { FavoriteButton } from './FavoriteButton';
import { OpenBadge } from './OpenBadge';
import { PickBadge } from './PickBadge';
import { PriceChip } from './PriceChip';

const STALE_MONTHS = 6;
const WEEK_ORDER: Weekday[] = [1, 2, 3, 4, 5, 6, 0];

function isStale(updatedAt: string | undefined, now: Date) {
  if (!updatedAt) return false;
  const limit = new Date(now);
  limit.setMonth(limit.getMonth() - STALE_MONTHS);
  return new Date(`${updatedAt}T00:00:00+08:00`) < limit;
}

/** 外部導航網址由程式產生（§11.8） */
function mapLinks(shop: Shop) {
  const q = encodeURIComponent(`${shop.name}${shop.branch ?? ''}`);
  const { lat, lng } = shop.location;
  return {
    google: shop.googlePlaceId
      ? `https://www.google.com/maps/search/?api=1&query=${q}&query_place_id=${shop.googlePlaceId}`
      : `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`,
    apple: `https://maps.apple.com/?ll=${lat},${lng}&q=${q}`,
  };
}

interface Props {
  shop: Shop;
  info: OpenInfo;
  now: Date;
  onClose: () => void;
  onCollapse: () => void;
}

export function ShopDetail({ shop, info, now, onClose, onCollapse }: Props) {
  const links = mapLinks(shop);
  const route = useRoute(shop.id);
  const requestFitRoute = useUiStore((s) => s.requestFitRoute);
  const userLocation = useUiStore((s) => s.userLocation);
  const distance = formatDistanceFrom(userLocation, shop.location);
  const today = (new Date(now.getTime() + 8 * 3600_000).getUTCDay()) as Weekday;
  const { hours } = shop;
  const pick = getPick(shop.id);

  return (
    <article className="shop-detail" aria-labelledby="shop-detail-title">
      <div className="detail-title-row">
        <h2 id="shop-detail-title">
          {shop.name}
          {shop.branch && <small> {shop.branch}</small>}
        </h2>
        <div className="detail-actions">
          <FavoriteButton shopId={shop.id} name={shop.name} />
          <button type="button" className="close-button desktop-detail-collapse" onClick={onCollapse} aria-label="收合店家資訊" title="收合店家資訊">
            <PanelRightClose size={18} />
          </button>
          <button type="button" className="close-button" onClick={onClose} aria-label="關閉店家資訊" title="關閉（Esc）">
            ✕
          </button>
        </div>
      </div>
      <div className="shop-card-meta">
        <PriceChip price={shop.price} />
        <span>{shop.types.map((t) => typeLabels[t]).join('・')}</span>
        <span>
          {shop.zone} {zoneLabels[shop.zone]}
        </span>
        {shop.walkMinutes !== undefined && <span>步行 {shop.walkMinutes} 分</span>}
        {distance && <span>{distance}</span>}
      </div>
      <div className="shop-card-badges">
        <OpenBadge info={info} />
        <PickBadge shopId={shop.id} />
      </div>

      {shop.photos?.length ? (
        <div className="photos">
          {shop.photos.map((p) => (
            <figure key={p.path}>
              <img src={`${import.meta.env.BASE_URL}${p.path.replace(/^\//, '')}`} alt={p.alt} loading="lazy" />
              <figcaption>攝影：{p.credit}</figcaption>
            </figure>
          ))}
        </div>
      ) : null}

      {pick?.reason && (
        <section className="pick-reason">
          <h3>學長推薦</h3>
          <p>{pick.reason}</p>
        </section>
      )}

      {shop.priceNote && <p className="price-note">{shop.priceNote}</p>}
      <p>{shop.description}</p>

      {shop.tips?.length ? (
        <section>
          <h3>小撇步</h3>
          <ul className="tips">
            {shop.tips.map((tip) => (
              <li key={tip}>{tip}</li>
            ))}
          </ul>
        </section>
      ) : null}

      {shop.tags.length > 0 && (
        <ul className="tag-list" aria-label="標籤">
          {shop.tags.map((t) => (
            <li key={t}>{tagLabels[t]}</li>
          ))}
        </ul>
      )}

      <section>
        <h3>營業時間</h3>
        {hours.status === 'unknown' ? (
          <p>營業時間未確認</p>
        ) : (
          <table className="hours-table">
            <tbody>
              {WEEK_ORDER.map((d) => {
                const ranges = hours.weekly[d];
                return (
                  <tr key={d} aria-current={d === today ? 'date' : undefined}>
                    <th scope="row">週{weekdayLabels[d]}</th>
                    <td>{ranges?.length ? ranges.map((r) => `${r.open}–${r.close}`).join('、') : '公休'}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
        {hours.note && <p className="muted">{hours.note}</p>}
      </section>

      {route.data && (
        <section>
          <h3>從北商正門走過去</h3>
          <p>
            約 {route.data.properties.durationMinutes} 分鐘・{route.data.properties.distanceMeters} 公尺
          </p>
          <button type="button" className="secondary-button" onClick={requestFitRoute}>
            在地圖上看步行路線
          </button>
          <p className="muted">路線依 OpenStreetMap 道路資料計算，僅供參考。</p>
        </section>
      )}

      <section>
        <h3>地址</h3>
        <p>{shop.address}</p>
        <div className="nav-links">
          <a href={links.google} target="_blank" rel="noopener noreferrer">
            Google 地圖導航
          </a>
          <a href={links.apple} target="_blank" rel="noopener noreferrer">
            Apple 地圖導航
          </a>
        </div>
      </section>

      {shop.updatedAt && (
        <p className="muted">
          <>
            資料確認日：{shop.updatedAt}
            {shop.verifiedBy && `・${shop.verifiedBy}`}
            {isStale(shop.updatedAt, now) && <span className="stale">・資料可能過期</span>}
          </>
        </p>
      )}
    </article>
  );
}
