import fc from 'fast-check';
import { afterEach, describe, expect, it } from 'vitest';

import { getOpenInfo, rangesOn, taipeiDay, toMinutes } from '../../src/domain/openingHours';
import type { ShopHours, TimeRange } from '../../src/domain/types';
import { instant, shopHours, timeRange } from './arbitraries';

// 營業狀態的不變量。參考模型：把前兩天到今天的每個時段攤成「絕對時間區間」，
// 現在落在任一區間內就是營業中。和實作（只看昨天的跨日時段＋今天）寫法不同，互相對照。

const MIN = 60_000;
const DAY = 86_400_000;
const TPE = 8 * 3600_000;

/** 台北某天 00:00 的 UTC 毫秒 */
const taipeiMidnight = (d: Date) => {
  const t = d.getTime() + TPE;
  return t - (((t % DAY) + DAY) % DAY) - TPE;
};

function absoluteIntervals(hours: ShopHours, now: Date): [number, number, TimeRange][] {
  const out: [number, number, TimeRange][] = [];
  for (let back = 2; back >= 0; back--) {
    const start = taipeiMidnight(new Date(now.getTime() - back * DAY));
    for (const r of rangesOn(hours, taipeiDay(new Date(start)))) {
      const o = toMinutes(r.open);
      let c = toMinutes(r.close);
      if (!(r.open === '00:00' && r.close === '24:00') && c <= o) c += 1440;
      out.push([start + o * MIN, start + c * MIN, r]);
    }
  }
  return out;
}

const isOpenInModel = (hours: ShopHours, at: Date) =>
  absoluteIntervals(hours, at).some(([a, b]) => at.getTime() >= a && at.getTime() < b);

const active = (hours: ShopHours) => ({ status: 'active' as const, hours: { ...hours, status: 'verified' as const } });

describe('getOpenInfo 不變量', () => {
  const originalTz = process.env.TZ;
  afterEach(() => {
    process.env.TZ = originalTz;
  });

  it('營業中（open／closing-soon）⇔ 參考模型判定營業中', () => {
    fc.assert(
      fc.property(shopHours, instant, (hours, now) => {
        const { status } = getOpenInfo(active(hours), now);
        expect(status === 'open' || status === 'closing-soon').toBe(isOpenInModel(hours, now));
      }),
      { numRuns: 2000 },
    );
  });

  it('打烊時間是「真的關門」的時刻：之前一路營業、到點關門；沒給打烊時間代表至少再開 24 小時', () => {
    fc.assert(
      fc.property(shopHours, instant, (hours, now) => {
        const info = getOpenInfo(active(hours), now);
        if (info.status !== 'open' && info.status !== 'closing-soon') return;
        const t = now.getTime();
        // 往後逐分鐘找第一個關門的時刻（最多看 24 小時）
        let closedAfter: number | undefined;
        for (let m = 1; m <= 1440; m++) {
          if (!isOpenInModel(hours, new Date(t + m * MIN))) {
            closedAfter = m;
            break;
          }
        }
        if (info.closesAt === undefined) {
          expect(closedAfter).toBeUndefined();
          expect(info.status).toBe('open');
          return;
        }
        expect(closedAfter).toBeDefined();
        const closeAt = taipeiDay(new Date(t + closedAfter! * MIN)).minutes;
        expect(toMinutes(info.closesAt) % 1440).toBe(closeAt);
        expect(info.status === 'closing-soon').toBe(closedAfter! <= 30);
      }),
      { numRuns: 1500 },
    );
  });

  it('反例回歸：週六接週日的 00:00–00:00 連續營業，週六 23:30 不是即將打烊', () => {
    const hours: ShopHours = { status: 'verified', weekly: { 0: [{ open: '00:00', close: '00:00' }], 6: [{ open: '00:00', close: '00:00' }] } };
    expect(getOpenInfo(active(hours), new Date('2030-03-02T15:30:00Z'))).toEqual({ status: 'open' });
  });

  it('反例回歸：只有週四 24 小時，週四 23:31 是即將打烊（24:00）', () => {
    const hours: ShopHours = { status: 'verified', weekly: { 4: [{ open: '00:00', close: '24:00' }] } };
    expect(getOpenInfo(active(hours), new Date('2029-02-01T15:31:00Z'))).toEqual({ status: 'closing-soon', closesAt: '24:00' });
  });

  it('closed 的 opensAt 是今天之後最早的開店時間，day-off 代表今天沒有時段', () => {
    fc.assert(
      fc.property(shopHours, instant, (hours, now) => {
        const info = getOpenInfo(active(hours), now);
        const today = taipeiDay(now);
        const todays = rangesOn(hours, today);
        if (info.status === 'day-off') expect(todays).toEqual([]);
        if (info.status === 'closed') {
          const later = todays.map((r) => toMinutes(r.open)).filter((o) => o > today.minutes);
          const expected = later.length ? later.reduce((a, b) => Math.min(a, b)) : undefined;
          expect(info.opensAt === undefined ? undefined : toMinutes(info.opensAt)).toBe(expected);
        }
      }),
      { numRuns: 2000 },
    );
  });

  it('結果只取決於時刻，與電腦時區無關（曾因時區出錯，才有 npm run test:tz）', () => {
    fc.assert(
      fc.property(shopHours, instant, (hours, now) => {
        const results = ['UTC', 'Asia/Taipei', 'America/New_York', 'Pacific/Kiritimati', 'Pacific/Pago_Pago'].map((tz) => {
          process.env.TZ = tz;
          return getOpenInfo(active(hours), now);
        });
        for (const r of results) expect(r).toEqual(results[0]);
      }),
      { numRuns: 300 },
    );
  });

  it('暫停營業、時間未確認優先於任何營業時間', () => {
    fc.assert(
      fc.property(shopHours, instant, (hours, now) => {
        expect(getOpenInfo({ status: 'temporarily-closed', hours }, now)).toEqual({ status: 'temporarily-closed' });
        expect(getOpenInfo({ status: 'active', hours: { ...hours, status: 'unknown' } }, now)).toEqual({ status: 'hours-unknown' });
      }),
    );
  });
});

describe('rangesOn 優先順序：exceptions > monthlyClosures > weekly', () => {
  it('當天有例外就只看例外', () => {
    fc.assert(
      fc.property(shopHours, instant, fc.boolean(), fc.array(timeRange, { maxLength: 2 }), (hours, now, closed, ranges) => {
        const day = taipeiDay(now);
        const h: ShopHours = { ...hours, exceptions: [{ date: day.ymd, closed, ranges }] };
        expect(rangesOn(h, day)).toEqual(closed ? [] : ranges);
      }),
    );
  });

  it('沒有例外時，符合每月公休的那天為空，否則等於 weekly', () => {
    fc.assert(
      fc.property(shopHours, instant, (hours, now) => {
        const day = taipeiDay(now);
        const h: ShopHours = { ...hours, exceptions: [] };
        const off = (h.monthlyClosures ?? []).some(
          (c) => c.weekday === day.weekday && (c.nth.includes(day.nth as 1) || (day.isLast && c.nth.includes(-1))),
        );
        expect(rangesOn(h, day)).toEqual(off ? [] : (h.weekly[day.weekday] ?? []));
      }),
    );
  });
});

describe('taipeiDay', () => {
  it('nth 與 isLast 和直接數日曆的結果一致', () => {
    fc.assert(
      fc.property(instant, (now) => {
        const d = taipeiDay(now);
        const [y, m, date] = d.ymd.split('-').map(Number);
        // 直接數：本月 1 號到今天，同星期幾出現幾次
        let count = 0;
        for (let i = date; i >= 1; i -= 7) count++;
        const daysInMonth = new Date(Date.UTC(y, m, 0)).getUTCDate();
        expect(d.nth).toBe(count);
        expect(d.isLast).toBe(date + 7 > daysInMonth);
        expect(new Date(`${d.ymd}T00:00:00Z`).getUTCDay()).toBe(d.weekday);
        expect(d.minutes).toBe(Math.floor((now.getTime() + TPE - Date.UTC(y, m - 1, date)) / MIN));
      }),
      { numRuns: 1000 },
    );
  });
});
