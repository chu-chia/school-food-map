import { useQuery } from '@tanstack/react-query';
import { useEffect } from 'react';

import { PageLayout } from '../../components/layout/PageLayout';
import { COURSE, TEAM_MEMBERS } from '../../content/site';
import { shopRepo } from '../../data';

const formatDate = (iso?: string) => (iso ? iso.slice(0, 10) : '—');

export function AboutPage() {
  useEffect(() => {
    document.title = '關於本專案｜北商美食地圖';
  }, []);

  const { data } = useQuery({ queryKey: ['shops', { sort: 'walk' }], queryFn: () => shopRepo.list({ sort: 'walk' }) });

  return (
    <PageLayout title="關於本專案">
      <section className="tip-section">
        <h2>專案緣起</h2>
        <p>
          本網站源自「{COURSE.name}」課程的「{COURSE.assignment}」。我們把紙本地圖延伸成可以操作的網站，主題是「北商大周邊吃什麼」，希望讓新生、來參訪的高中生與校外訪客更認識北商大與周邊環境。
        </p>
      </section>

      <section className="tip-section">
        <h2>團隊成員</h2>
        {TEAM_MEMBERS.length ? (
          <ul>
            {TEAM_MEMBERS.map((m) => (
              <li key={m.name}>
                {m.name}
                {m.role && <span className="muted">｜{m.role}</span>}
              </li>
            ))}
          </ul>
        ) : (
          <p className="muted">（待補）</p>
        )}
      </section>

      <section className="tip-section">
        <h2>資料來源與更新</h2>
        <ul>
          <li>
            店家名稱、位置與部分營業時間取自{' '}
            <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">
              OpenStreetMap
            </a>
            ，依{' '}
            <a href="https://opendatacommons.org/licenses/odbl/" target="_blank" rel="noopener noreferrer">
              ODbL
            </a>{' '}
            授權使用，© OpenStreetMap contributors。
          </li>
          <li>
            地圖底圖：
            <a href="https://openfreemap.org" target="_blank" rel="noopener noreferrer">
              OpenFreeMap
            </a>
            、© OpenMapTiles、© OpenStreetMap contributors。
          </li>
          <li>價位、介紹與小撇步由團隊整理撰寫；每間店的資訊卡會標示實地確認日期。</li>
          <li>
            目前收錄 {data?.total ?? '—'} 間，資料更新：{formatDate(data?.generatedAt)}
          </li>
        </ul>
        <p className="muted">發現資料錯誤（例如店家已歇業、價格變動）歡迎告訴我們。</p>
      </section>

      <section className="tip-section">
        <h2>隱私</h2>
        <ul>
          <li>本網站不需要登入，也不使用追蹤型 cookie。</li>
          <li>篩選條件只存在網址中；2D／3D 偏好存在你的瀏覽器，不會上傳。</li>
          <li>若日後提供「我的位置」功能，定位只在你主動點擊後取得、只用於當次距離計算，不會上傳或保存。</li>
        </ul>
      </section>
    </PageLayout>
  );
}
