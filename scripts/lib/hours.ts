import type { TimeRange, Weekday } from '../../src/domain/types';

// 試算表的營業時間簡寫（開發文件 §9.3），星期 0 = 日：
//   1-5 11:00-14:00,17:00-21:00 | 6 11:00-21:30
//   5-6 18:00-02:00      ← 跨日
//   0-6 00:00-24:00      ← 24 小時
//   1 休                 ← 明確標示公休（等同不寫）
// 後面的群組會覆蓋前面同一天的設定

export type Weekly = Partial<Record<Weekday, TimeRange[]>>;

const TIME = /^(\d{1,2}):([0-5]\d)$/;

/** 允許 25:00–29:59 表示凌晨（OSM 常見寫法），換算成 01:00–05:59 */
function normalizeTime(t: string): string {
  const m = TIME.exec(t.trim());
  if (!m) throw new Error(`時間「${t}」格式錯誤，須為 HH:mm`);
  let h = Number(m[1]);
  if (h === 24 && m[2] !== '00') throw new Error(`時間「${t}」超過 24:00`);
  if (h > 29) throw new Error(`時間「${t}」格式錯誤`);
  if (h > 24) h -= 24;
  return `${String(h).padStart(2, '0')}:${m[2]}`;
}

function parseTimes(spec: string): TimeRange[] {
  return spec.split(',').map((part) => {
    const [open, close, extra] = part.split('-');
    if (!open || !close || extra !== undefined) throw new Error(`時段「${part}」須為 HH:mm-HH:mm`);
    return { open: normalizeTime(open), close: normalizeTime(close) };
  });
}

/** "1-5" → [1..5]；"5-1" 跨週 → [5,6,0,1]；"0,6" → [0,6] */
function parseDays(spec: string): Weekday[] {
  const days: Weekday[] = [];
  for (const part of spec.split(',')) {
    const m = /^([0-6])(?:-([0-6]))?$/.exec(part.trim());
    if (!m) throw new Error(`星期「${part}」須為 0–6（0 = 日）或範圍如 1-5`);
    const from = Number(m[1]);
    const to = m[2] === undefined ? from : Number(m[2]);
    for (let d = from; ; d = (d + 1) % 7) {
      days.push(d as Weekday);
      if (d === to) break;
    }
  }
  return days;
}

export function parseHoursShorthand(input: string): Weekly {
  const weekly: Weekly = {};
  for (const group of input.split('|').map((g) => g.trim()).filter(Boolean)) {
    const m = /^(\S+)\s+(.+)$/.exec(group);
    if (!m) throw new Error(`「${group}」須為「星期 時段」，例如 1-5 11:00-21:00`);
    const days = parseDays(m[1]);
    const closed = /^(休|公休|off)$/i.test(m[2].trim());
    const ranges = closed ? [] : parseTimes(m[2].replace(/\s+/g, ''));
    for (const d of days) {
      if (closed) delete weekly[d];
      else weekly[d] = ranges;
    }
  }
  return weekly;
}

/** 把相同時段的星期合併輸出，例如 {1..5: A, 6: B} → "1-5 A | 6 B" */
export function formatHoursShorthand(weekly: Weekly): string {
  const key = (r?: TimeRange[]) => (r?.length ? r.map((x) => `${x.open}-${x.close}`).join(',') : '');
  const groups: { days: number[]; times: string }[] = [];
  for (const d of [1, 2, 3, 4, 5, 6, 0] as Weekday[]) {
    const times = key(weekly[d]);
    if (!times) continue;
    const g = groups.find((x) => x.times === times);
    if (g) g.days.push(d);
    else groups.push({ days: [d], times });
  }
  const daysText = (days: number[]) => {
    // 依週一到週日的順序，把連續的天數壓成範圍
    const order = [1, 2, 3, 4, 5, 6, 0];
    const idx = days.map((d) => order.indexOf(d)).sort((a, b) => a - b);
    const parts: string[] = [];
    for (let i = 0; i < idx.length; ) {
      let j = i;
      while (j + 1 < idx.length && idx[j + 1] === idx[j] + 1) j++;
      const [a, b] = [order[idx[i]], order[idx[j]]];
      parts.push(j - i >= 1 ? `${a}-${b}` : `${a}`);
      i = j + 1;
    }
    return parts.join(',');
  };
  return groups.map((g) => `${g.days.length === 7 ? '0-6' : daysText(g.days)} ${g.times}`).join(' | ');
}

// ---------- OpenStreetMap opening_hours ----------

const OSM_DAYS: Record<string, Weekday> = { Mo: 1, Tu: 2, We: 3, Th: 4, Fr: 5, Sa: 6, Su: 0 };
const OSM_DAY = '(?:Mo|Tu|We|Th|Fr|Sa|Su)';
const OSM_DAY_SPEC = new RegExp(`^${OSM_DAY}(?:-${OSM_DAY})?(?:,${OSM_DAY}(?:-${OSM_DAY})?)*$`);

function osmDays(spec: string): Weekday[] {
  const days: Weekday[] = [];
  for (const part of spec.split(',')) {
    const [a, b] = part.split('-');
    const from = OSM_DAYS[a];
    const to = b ? OSM_DAYS[b] : from;
    for (let d = from; ; d = ((d + 1) % 7) as Weekday) {
      days.push(d);
      if (d === to) break;
    }
  }
  return days;
}

/**
 * 轉換常見的 OSM opening_hours（例如 "Mo-Fr 11:00-14:00,17:00-21:00; Sa off"）。
 * 含國定假日、月份、日出日落等複雜寫法時回傳 null，交給人工處理。
 */
export function osmToWeekly(raw: string): Weekly | null {
  const text = raw.trim();
  if (text === '24/7') return Object.fromEntries([0, 1, 2, 3, 4, 5, 6].map((d) => [d, [{ open: '00:00', close: '24:00' }]]));

  const weekly: Weekly = {};
  for (let rule of text.split(';').map((r) => r.trim()).filter(Boolean)) {
    if (/^PH\s+(off|closed)$/i.test(rule)) continue; // 國定假日公休，另外處理
    // "Sa-Su, PH 11:00-19:00" → "Sa-Su 11:00-19:00"（國定假日另外處理）
    rule = rule.replace(/,\s+/g, ',').replace(/,PH\b|\bPH,/g, '');
    const m = /^(\S+)\s+(.+)$/.exec(rule);
    let daySpec: string;
    let timeSpec: string;
    if (m && OSM_DAY_SPEC.test(m[1])) {
      daySpec = m[1];
      timeSpec = m[2];
    } else if (/^[\d:,\s-]+$/.test(rule)) {
      daySpec = 'Mo-Su'; // 只寫時間 = 每天
      timeSpec = rule;
    } else {
      return null;
    }
    const days = osmDays(daySpec);
    if (/^(off|closed)$/i.test(timeSpec.trim())) {
      for (const d of days) delete weekly[d];
      continue;
    }
    let ranges: TimeRange[];
    try {
      ranges = parseTimes(timeSpec.replace(/\s+/g, ''));
    } catch {
      return null;
    }
    for (const d of days) weekly[d] = ranges;
  }
  return Object.keys(weekly).length ? weekly : null;
}
