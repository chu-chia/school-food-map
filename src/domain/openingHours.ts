import type { OpenInfo, OpenStatus, Shop, ShopHours, TimeRange, Weekday } from './types';

// 規則見開發文件 §7.4
const TPE_OFFSET = 8 * 3600_000; // 台灣固定 UTC+8，無夏令時間
const DAY = 86_400_000;
const CLOSING_SOON_MINUTES = 30;

export const toMinutes = (hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
};

const toHHmm = (minutes: number) => {
  const m = minutes % 1440;
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
};

const is24h = (r: TimeRange) => r.open === '00:00' && r.close === '24:00';
const isOvernight = (r: TimeRange) => toMinutes(r.close) <= toMinutes(r.open);

interface TaipeiDay {
  ymd: string;
  weekday: Weekday;
  nth: number;
  isLast: boolean;
  minutes: number;
}

export function taipeiDay(d: Date): TaipeiDay {
  const t = new Date(d.getTime() + TPE_OFFSET);
  const y = t.getUTCFullYear();
  const mo = t.getUTCMonth();
  const date = t.getUTCDate();
  return {
    ymd: t.toISOString().slice(0, 10),
    weekday: t.getUTCDay() as Weekday,
    nth: Math.ceil(date / 7),
    isLast: date + 7 > new Date(Date.UTC(y, mo + 1, 0)).getUTCDate(),
    minutes: t.getUTCHours() * 60 + t.getUTCMinutes(),
  };
}

/** 某一天的實際時段：exceptions > monthlyClosures > weekly */
export function rangesOn(hours: ShopHours, day: Pick<TaipeiDay, 'ymd' | 'weekday' | 'nth' | 'isLast'>): TimeRange[] {
  const ex = hours.exceptions?.find((e) => e.date === day.ymd);
  if (ex) return ex.closed ? [] : (ex.ranges ?? []);
  const monthlyOff = hours.monthlyClosures?.some(
    (c) =>
      c.weekday === day.weekday &&
      (c.nth.includes(day.nth as 1) || (day.isLast && c.nth.includes(-1))),
  );
  if (monthlyOff) return [];
  return hours.weekly[day.weekday] ?? [];
}

/** 時段換成以「今天 00:00」為 0 的分鐘區間 [start, end)；dayOffset 為 -1 昨天、0 今天、1 明天 */
function toInterval(r: TimeRange, dayOffset: number): [number, number] {
  const o = toMinutes(r.open);
  let c = toMinutes(r.close);
  if (!is24h(r) && isOvernight(r)) c += 1440;
  return [o + dayOffset * 1440, c + dayOffset * 1440];
}

export function getOpenInfo(shop: Pick<Shop, 'status' | 'hours'>, now: Date = new Date()): OpenInfo {
  if (shop.status === 'temporarily-closed') return { status: 'temporarily-closed' };
  if (shop.hours.status === 'unknown') return { status: 'hours-unknown' };

  const today = taipeiDay(now);
  const todays = rangesOn(shop.hours, today);

  // 昨天（跨日時段延續到今天，例如週五 22:00–02:00 的週六 01:00）、今天、明天的時段攤在同一條時間軸上。
  // 從涵蓋現在的時段往後接上銜接的時段，才不會在「今天 24:00 接明天 00:00」或相鄰時段時誤報即將打烊
  const intervals = [-1, 0, 1].flatMap((offset) =>
    rangesOn(shop.hours, offset ? taipeiDay(new Date(now.getTime() + offset * DAY)) : today).map((r) => toInterval(r, offset)),
  );
  const at = today.minutes;
  if (intervals.some(([s, e]) => s <= at && at < e)) {
    let end = at;
    for (let extended = true; extended; ) {
      extended = false;
      for (const [s, e] of intervals) {
        if (s <= end && e > end) [end, extended] = [e, true];
      }
    }
    // 至少還會再開 24 小時（例如 24 小時營業）就不提打烊時間
    if (end - at >= 1440) return { status: 'open' };
    const closesAt = end % 1440 === 0 ? '24:00' : toHHmm(end);
    return { status: end - at <= CLOSING_SOON_MINUTES ? 'closing-soon' : 'open', closesAt };
  }

  if (!todays.length) return { status: 'day-off' };
  const next = todays.map((r) => toMinutes(r.open)).filter((o) => o > today.minutes).sort((a, b) => a - b)[0];
  return { status: 'closed', opensAt: next === undefined ? undefined : toHHmm(next) };
}

export const getOpenStatus = (shop: Pick<Shop, 'status' | 'hours'>, now?: Date): OpenStatus =>
  getOpenInfo(shop, now).status;

export const isOpenNow = (status: OpenStatus) => status === 'open' || status === 'closing-soon';
