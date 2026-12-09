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

function openAt(r: TimeRange, at: number): OpenInfo | null {
  if (is24h(r)) return { status: 'open' };
  const o = toMinutes(r.open);
  let c = toMinutes(r.close);
  if (c <= o) c += 1440;
  if (at < o || at >= c) return null;
  return { status: c - at <= CLOSING_SOON_MINUTES ? 'closing-soon' : 'open', closesAt: r.close };
}

export function getOpenInfo(shop: Pick<Shop, 'status' | 'hours'>, now: Date = new Date()): OpenInfo {
  if (shop.status === 'temporarily-closed') return { status: 'temporarily-closed' };
  if (shop.hours.status === 'unknown') return { status: 'hours-unknown' };

  const today = taipeiDay(now);
  const yesterday = taipeiDay(new Date(now.getTime() - DAY));

  // 1) 前一天延續到今天的跨日時段，例如週五 22:00–02:00 的週六 01:00
  for (const r of rangesOn(shop.hours, yesterday)) {
    if (!isOvernight(r)) continue;
    const info = openAt(r, today.minutes + 1440);
    if (info) return info;
  }

  // 2) 今天的時段（可能有午休，分成多段）
  const todays = rangesOn(shop.hours, today);
  for (const r of todays) {
    const info = openAt(r, today.minutes);
    if (info) return info;
  }

  if (!todays.length) return { status: 'day-off' };
  const next = todays.map((r) => toMinutes(r.open)).filter((o) => o > today.minutes).sort((a, b) => a - b)[0];
  return { status: 'closed', opensAt: next === undefined ? undefined : toHHmm(next) };
}

export const getOpenStatus = (shop: Pick<Shop, 'status' | 'hours'>, now?: Date): OpenStatus =>
  getOpenInfo(shop, now).status;

export const isOpenNow = (status: OpenStatus) => status === 'open' || status === 'closing-soon';
