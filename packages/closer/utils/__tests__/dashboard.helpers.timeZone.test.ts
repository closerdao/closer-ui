import {
  formatDateForApi,
  getDateRange,
  toEndOfDay,
  toStartOfDay,
} from '../dashboard.helpers';

describe('dashboard date helpers without a configured time zone', () => {
  const defaultTimezone = process.env.NEXT_PUBLIC_DEFAULT_TIMEZONE;

  beforeEach(() => {
    process.env.NEXT_PUBLIC_DEFAULT_TIMEZONE = 'Pacific/Kiritimati';
  });

  afterEach(() => {
    if (defaultTimezone === undefined) {
      delete process.env.NEXT_PUBLIC_DEFAULT_TIMEZONE;
    } else {
      process.env.NEXT_PUBLIC_DEFAULT_TIMEZONE = defaultTimezone;
    }
  });

  it('formats a date in the default time zone', () => {
    expect(formatDateForApi(new Date('2026-03-10T12:00:00.000Z'), '')).toBe(
      '2026-03-11',
    );
  });

  it('bounds a day in the default time zone', () => {
    expect(toStartOfDay('2026-03-10', '').toISOString()).toBe(
      '2026-03-09T10:00:00.000Z',
    );
    expect(toEndOfDay('2026-03-10', '').toISOString()).toBe(
      '2026-03-10T09:59:59.999Z',
    );
  });

  it('keeps a configured time zone', () => {
    expect(toStartOfDay('2026-03-10', 'UTC').toISOString()).toBe(
      '2026-03-10T00:00:00.000Z',
    );
  });

  it('builds a range', () => {
    const { start, end } = getDateRange({
      timeFrame: 'today',
      fromDate: '',
      toDate: '',
      timeZone: '',
    });

    expect(end.getTime()).toBeGreaterThan(start.getTime());
  });
});

describe('relative dashboard ranges', () => {
  afterEach(() => {
    jest.useRealTimers();
  });

  it("starts today at the property's day, not the browser's", () => {
    jest.useFakeTimers().setSystemTime(new Date('2026-03-10T23:00:00.000Z'));
    const { start, end } = getDateRange({
      timeFrame: 'today',
      fromDate: '',
      toDate: '',
      timeZone: 'Pacific/Kiritimati',
    });

    expect(start.toISOString()).toBe('2026-03-10T10:00:00.000Z');
    expect(end.toISOString()).toBe('2026-03-11T09:59:59.999Z');
  });

  it('keeps a picked custom day as the browser shows it', () => {
    const { start } = getDateRange({
      timeFrame: 'custom',
      fromDate: '2026-03-10',
      toDate: '2026-03-12',
      timeZone: 'UTC',
    });

    expect(start.toISOString()).toBe('2026-03-10T00:00:00.000Z');
  });
});
