import { useQuery } from '@tanstack/react-query';
import { useEffect } from 'react';
import { Link } from 'react-router';

import { PageLayout } from '../../components/layout/PageLayout';
import { PriceChip } from '../../components/shop/PriceChip';
import { STUDENT_TIPS } from '../../content/site';
import { shopRepo } from '../../data';
import { tagLabels } from '../../domain/labels';
import { toMinutes } from '../../domain/openingHours';
import type { Shop, Weekday } from '../../domain/types';

const PREVIEW = 8;

/** 任一天營業到 22:00 以後（含跨日） */
function openLate(shop: Shop): boolean {
  if (shop.hours.status === 'unknown') return false;
  return Object.values(shop.hours.weekly).some((ranges) =>
    ranges?.some((r) => {
      const close = toMinutes(r.close);
      return close <= toMinutes(r.open) || close >= 22 * 60;
    }),
  );
}

const closedOn = (shop: Shop, day: Weekday) => shop.hours.status !== 'unknown' && !shop.hours.weekly[day]?.length;

interface Section {
  id: string;
  title: string;
  intro: string;
  shops: Shop[];
  /** 可以在地圖上用篩選重現的網址 */
  mapSearch?: string;
}

function ShopLinks({ shops, mapSearch }: Pick<Section, 'shops' | 'mapSearch'>) {
  if (!shops.length) return <p className="muted">目前資料中還沒有符合的店家。</p>;
  return (
    <>
      <ul className="tip-shops">
        {shops.slice(0, PREVIEW).map((s) => (
          <li key={s.id}>
            <Link to={`/shop/${s.id}`}>
              {s.name}
              {s.branch && ` ${s.branch}`}
            </Link>
            <PriceChip price={s.price} />
            {s.walkMinutes !== undefined && <span className="muted">步行 {s.walkMinutes} 分</span>}
          </li>
        ))}
      </ul>
      {(shops.length > PREVIEW || mapSearch) && (
        <p>
          {mapSearch ? <Link to={`/?${mapSearch}`}>在地圖上看全部 {shops.length} 間 →</Link> : `共 ${shops.length} 間，以上列出最近的 ${PREVIEW} 間`}
        </p>
      )}
    </>
  );
}

export function TipsPage() {
  useEffect(() => {
    document.title = '學生小撇步｜北商美食地圖';
  }, []);

  const { data, isPending, isError } = useQuery({
    queryKey: ['shops', { sort: 'walk' }],
    queryFn: () => shopRepo.list({ sort: 'walk' }),
  });
  const shops = data?.items ?? [];

  // 各區塊直接由資料計算，資料更新後內容自動跟著變
  const sections: Section[] = [
    {
      id: 'study',
      title: '讀書、等上課的地方',
      intro: '有 Wi-Fi 或插座的店比較適合久坐。尖峰時段有些店會限時，建議先看資訊卡的標籤。',
      shops: shops.filter((s) => s.tags.includes('study-friendly') || s.tags.includes('wifi') || s.tags.includes('power-outlet')),
    },
    {
      id: 'late',
      title: '宵夜：營業到 22:00 以後',
      intro: '晚上下課或社團結束後還開著的店。營業時間以資料中的紀錄計算，出發前建議再確認。',
      shops: shops.filter((s) => s.tags.includes('late-night') || openLate(s)),
    },
    {
      id: 'cash',
      title: '記得帶現金',
      intro: '這些店只收現金，不能刷卡或用行動支付。',
      shops: shops.filter((s) => s.tags.includes('cash-only')),
      mapSearch: 'tags=cash-only',
    },
    {
      id: 'queue',
      title: '避開排隊',
      intro: '中午 12 點到 1 點是用餐尖峰，熱門店提早或晚一點去比較不用等。',
      shops: shops.filter((s) => s.tags.includes('queue')),
      mapSearch: 'tags=queue',
    },
    {
      id: 'sunday',
      title: '週日公休的店',
      intro: '週末來學校前先確認，以免撲空。',
      shops: shops.filter((s) => closedOn(s, 0)),
    },
    {
      id: 'veg',
      title: tagLabels['vegetarian-friendly'],
      intro: '有素食選擇的店。',
      shops: shops.filter((s) => s.tags.includes('vegetarian-friendly')),
      mapSearch: 'tags=vegetarian-friendly',
    },
  ];

  return (
    <PageLayout title="學生小撇步">
      {STUDENT_TIPS.length > 0 && (
        <section className="tip-section">
          <h2>學長姐的建議</h2>
          {STUDENT_TIPS.map((t) => (
            <div key={t.title}>
              <h3>{t.title}</h3>
              <p>{t.body}</p>
            </div>
          ))}
        </section>
      )}

      {isPending && <p className="muted">載入中…</p>}
      {isError && <p className="muted">資料載入失敗，請重新整理。</p>}
      {!isPending && !isError && (
        <>
          <nav className="tip-toc" aria-label="本頁目錄">
            {sections.map((s) => (
              <a key={s.id} href={`#${s.id}`}>
                {s.title}（{s.shops.length}）
              </a>
            ))}
          </nav>
          {sections.map((s) => (
            <section key={s.id} id={s.id} className="tip-section">
              <h2>{s.title}</h2>
              <p>{s.intro}</p>
              <ShopLinks shops={s.shops} mapSearch={s.mapSearch} />
            </section>
          ))}
        </>
      )}
    </PageLayout>
  );
}
