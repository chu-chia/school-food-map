import { describe, expect, it } from 'vitest';

import { formatHoursShorthand, osmToWeekly, parseHoursShorthand } from '../../scripts/lib/hours';

const r = (open: string, close: string) => ({ open, close });

describe('parseHoursShorthand', () => {
  it('解析多組星期與分段時間', () => {
    expect(parseHoursShorthand('1-5 11:00-14:00,17:00-21:00 | 6 11:00-21:30')).toEqual({
      1: [r('11:00', '14:00'), r('17:00', '21:00')],
      2: [r('11:00', '14:00'), r('17:00', '21:00')],
      3: [r('11:00', '14:00'), r('17:00', '21:00')],
      4: [r('11:00', '14:00'), r('17:00', '21:00')],
      5: [r('11:00', '14:00'), r('17:00', '21:00')],
      6: [r('11:00', '21:30')],
    });
  });

  it('跨週範圍、逗號列舉、後面覆蓋前面、休', () => {
    expect(Object.keys(parseHoursShorthand('5-1 18:00-02:00'))).toEqual(['0', '1', '5', '6']);
    expect(Object.keys(parseHoursShorthand('0,6 10:00-20:00'))).toEqual(['0', '6']);
    expect(parseHoursShorthand('0-6 08:00-18:00 | 3 休')[3]).toBeUndefined();
    expect(parseHoursShorthand('1 8:00-26:00')[1]).toEqual([r('08:00', '02:00')]);
  });

  it('格式錯誤時給出中文說明', () => {
    expect(() => parseHoursShorthand('週一 08:00-18:00')).toThrow(/星期/);
    expect(() => parseHoursShorthand('1-5 0800-1800')).toThrow(/時間/);
    expect(() => parseHoursShorthand('1-5')).toThrow(/星期 時段/);
  });
});

describe('formatHoursShorthand', () => {
  it('合併相同時段，整週寫成 0-6，可再解析回原值', () => {
    const weekly = parseHoursShorthand('0-6 07:00-15:00');
    expect(formatHoursShorthand(weekly)).toBe('0-6 07:00-15:00');
    const mixed = parseHoursShorthand('1-5 10:30-13:30,16:30-19:15 | 6 10:30-13:30 | 0 休');
    expect(formatHoursShorthand(mixed)).toBe('1-5 10:30-13:30,16:30-19:15 | 6 10:30-13:30');
    expect(parseHoursShorthand(formatHoursShorthand(mixed))).toEqual(mixed);
  });

  it('不連續的星期用逗號列出，且可再解析回原值', () => {
    const weekly = parseHoursShorthand('6-1 11:00-20:00');
    expect(formatHoursShorthand(weekly)).toBe('1,6-0 11:00-20:00');
    expect(parseHoursShorthand(formatHoursShorthand(weekly))).toEqual(weekly);
  });
});

describe('osmToWeekly', () => {
  it('轉換常見寫法', () => {
    expect(formatHoursShorthand(osmToWeekly('Mo-Sa 12:30-19:00')!)).toBe('1-6 12:30-19:00');
    expect(formatHoursShorthand(osmToWeekly('11:00-22:00')!)).toBe('0-6 11:00-22:00');
    expect(formatHoursShorthand(osmToWeekly('24/7')!)).toBe('0-6 00:00-24:00');
    expect(formatHoursShorthand(osmToWeekly('Mo-Fr 11:00-20:00; Sa-Su, PH 11:00-19:00')!)).toBe(
      '1-5 11:00-20:00 | 6-0 11:00-19:00',
    );
    expect(formatHoursShorthand(osmToWeekly('Mo 18:00-26:00; Tu-Su 12:00-26:00')!)).toBe(
      '1 18:00-02:00 | 2-0 12:00-02:00',
    );
    expect(formatHoursShorthand(osmToWeekly('Mo-Su 11:00-21:00; We off')!)).toBe('1-2,4-0 11:00-21:00');
  });

  it('無法可靠轉換時回傳 null，交給人工', () => {
    expect(osmToWeekly('Mo-Su 1800-25:00')).toBeNull();
    expect(osmToWeekly('Fr 17:00-22:00, Sa-Su 11:30-15:30, 17:40-22:00,Mo-Th appointments')).toBeNull();
    expect(osmToWeekly('Mo-Fr 08:00-17:00; Jan off')).toBeNull();
  });
});
