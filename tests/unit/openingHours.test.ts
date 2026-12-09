import { describe, expect, it } from 'vitest';

import { getOpenInfo, getOpenStatus, taipeiDay } from '../../src/domain/openingHours';
import type { Shop, ShopHours } from '../../src/domain/types';

// 以台北時間建立時刻；測試會在 TZ=UTC 與 TZ=America/New_York 下各跑一次（§13.2）
const tpe = (local: string) => new Date(`${local}:00+08:00`);

const shop = (hours: Partial<ShopHours>, status: Shop['status'] = 'active') => ({
  status,
  hours: { status: 'verified', weekly: {}, ...hours } as ShopHours,
});

const weekdays = (open: string, close: string, days = [1, 2, 3, 4, 5, 6]) =>
  Object.fromEntries(days.map((d) => [d, [{ open, close }]]));

// 2026-09-25 為週五、09-26 為週六、09-21 為九月第 3 個週一、09-28 為九月最後一個週一
describe('taipeiDay', () => {
  it('換算台北的日期與星期', () => {
    expect(taipeiDay(tpe('2026-09-25T23:30'))).toMatchObject({ ymd: '2026-09-25', weekday: 5, minutes: 1410 });
    expect(taipeiDay(tpe('2026-09-21T12:00'))).toMatchObject({ weekday: 1, nth: 3, isLast: false });
    expect(taipeiDay(tpe('2026-09-28T12:00'))).toMatchObject({ weekday: 1, nth: 4, isLast: true });
  });
});

describe('getOpenStatus', () => {
  const regular = shop({ weekly: weekdays('08:00', '18:00') });

  it('1. 一般營業時段內 → open', () => {
    expect(getOpenInfo(regular, tpe('2026-09-24T12:00'))).toEqual({ status: 'open', closesAt: '18:00' });
  });

  it('2. 開店前 → closed，並提供開店時間', () => {
    expect(getOpenInfo(regular, tpe('2026-09-24T07:00'))).toEqual({ status: 'closed', opensAt: '08:00' });
  });

  it('3. 打烊前 30 分內 → closing-soon', () => {
    expect(getOpenStatus(regular, tpe('2026-09-24T17:30'))).toBe('closing-soon');
    expect(getOpenStatus(regular, tpe('2026-09-24T17:29'))).toBe('open');
    expect(getOpenStatus(regular, tpe('2026-09-24T18:00'))).toBe('closed');
  });

  it('4. 午休時段 → closed，下次開店為下午時段', () => {
    const lunchBreak = shop({
      weekly: { 4: [{ open: '11:00', close: '14:00' }, { open: '17:00', close: '21:00' }] },
    });
    expect(getOpenInfo(lunchBreak, tpe('2026-09-24T15:00'))).toEqual({ status: 'closed', opensAt: '17:00' });
    expect(getOpenStatus(lunchBreak, tpe('2026-09-24T18:00'))).toBe('open');
  });

  const lateNight = shop({ weekly: { 5: [{ open: '22:00', close: '02:00' }] } });

  it('5. 週五 22:00–02:00，週六 01:00 → 週五時段的延續', () => {
    expect(getOpenInfo(lateNight, tpe('2026-09-26T01:00'))).toEqual({ status: 'open', closesAt: '02:00' });
    expect(getOpenStatus(lateNight, tpe('2026-09-26T01:45'))).toBe('closing-soon');
    expect(getOpenStatus(lateNight, tpe('2026-09-25T23:00'))).toBe('open');
  });

  it('6. 跨日時段結束後，依當天（週六）時段判斷', () => {
    expect(getOpenStatus(lateNight, tpe('2026-09-26T02:30'))).toBe('day-off');
  });

  it('7. 當天 weekly 沒有資料 → day-off', () => {
    expect(getOpenStatus(regular, tpe('2026-09-27T12:00'))).toBe('day-off'); // 週日
  });

  it('8. hours.status = unknown → hours-unknown，不可誤判為公休', () => {
    expect(getOpenStatus(shop({ status: 'unknown' }), tpe('2026-09-27T12:00'))).toBe('hours-unknown');
  });

  it('9. exceptions 指定當天公休 → day-off；指定特別時段則依該時段', () => {
    const s = shop({
      weekly: weekdays('08:00', '18:00'),
      exceptions: [
        { date: '2026-09-24', closed: true },
        { date: '2026-09-25', ranges: [{ open: '10:00', close: '12:00' }] },
      ],
    });
    expect(getOpenStatus(s, tpe('2026-09-24T12:00'))).toBe('day-off');
    expect(getOpenStatus(s, tpe('2026-09-25T09:00'))).toBe('closed');
    expect(getOpenStatus(s, tpe('2026-09-25T11:00'))).toBe('open');
  });

  it('10. 每月第 1、3 個週一公休；-1 表示最後一個', () => {
    const s = shop({ weekly: weekdays('08:00', '18:00'), monthlyClosures: [{ weekday: 1, nth: [1, 3] }] });
    expect(getOpenStatus(s, tpe('2026-09-21T12:00'))).toBe('day-off');
    expect(getOpenStatus(s, tpe('2026-09-14T12:00'))).toBe('open');
    const last = shop({ weekly: weekdays('08:00', '18:00'), monthlyClosures: [{ weekday: 1, nth: [-1] }] });
    expect(getOpenStatus(last, tpe('2026-09-28T12:00'))).toBe('day-off');
    expect(getOpenStatus(last, tpe('2026-09-21T12:00'))).toBe('open');
  });

  it('11. 00:00–24:00 → 23:50 仍是 open，不顯示即將打烊', () => {
    const allDay = shop({ weekly: weekdays('00:00', '24:00', [0, 1, 2, 3, 4, 5, 6]) });
    expect(getOpenStatus(allDay, tpe('2026-09-24T23:50'))).toBe('open');
    expect(getOpenStatus(allDay, tpe('2026-09-24T00:00'))).toBe('open');
  });

  it('12. 店家 temporarily-closed → temporarily-closed', () => {
    expect(getOpenStatus(shop({ weekly: weekdays('00:00', '24:00') }, 'temporarily-closed'), tpe('2026-09-24T12:00'))).toBe(
      'temporarily-closed',
    );
  });

  it('跨日時段的前一天被 exceptions 公休時，隔天凌晨不算營業', () => {
    const s = shop({ weekly: { 5: [{ open: '22:00', close: '02:00' }] }, exceptions: [{ date: '2026-09-25', closed: true }] });
    expect(getOpenStatus(s, tpe('2026-09-26T01:00'))).toBe('day-off');
  });
});
