import {
  instantToPropertyDay,
  pickerDateToCalendarDay,
} from '../booking.helpers';

describe('pickerDateToCalendarDay', () => {
  it('reads a picker Date in the browser zone', () => {
    expect(pickerDateToCalendarDay(new Date(2026, 8, 20))).toBe('2026-09-20');
    expect(pickerDateToCalendarDay(new Date(2026, 8, 20, 23, 59))).toBe(
      '2026-09-20',
    );
  });

  it('keeps a date-only string on the same day in every zone', () => {
    expect(pickerDateToCalendarDay('2026-09-20')).toBe('2026-09-20');
  });

  it('returns an empty string for missing values', () => {
    expect(pickerDateToCalendarDay(null)).toBe('');
    expect(pickerDateToCalendarDay(undefined)).toBe('');
  });
});

describe('instantToPropertyDay', () => {
  it('reads a stored instant in the property zone, not the browser zone', () => {
    const instant = '2026-09-19T23:30:00.000Z';
    expect(instantToPropertyDay(instant, 'Europe/Lisbon')).toBe('2026-09-20');
    expect(instantToPropertyDay(instant, 'America/New_York')).toBe(
      '2026-09-19',
    );
    expect(instantToPropertyDay(new Date(instant), 'Asia/Tokyo')).toBe(
      '2026-09-20',
    );
  });
});
