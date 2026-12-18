import dayjs from 'dayjs';

import type { BookingRulesConfig } from '../types/api';
import { pickerDateToCalendarDay } from './booking.helpers';

export const ARRIVAL_WEEKDAYS = [
  'sunday',
  'monday',
  'tuesday',
  'wednesday',
  'thursday',
  'friday',
  'saturday',
] as const;

const DAY = /^\d{4}-\d{2}-\d{2}$/;

const dayText = (value: unknown) =>
  typeof value === 'string' ? value.trim() : '';

export const hasArrivalBlocks = (
  rules: Partial<BookingRulesConfig> | null | undefined,
) =>
  Boolean(
    rules?.enabled &&
    (rules.arrivalBlockedWeekdays?.length ||
      rules.arrivalBlockedPeriods?.length),
  );

// Same rule as the API's stay create: weekday names, or inclusive YYYY-MM-DD periods where no end means one day; the forced day (an event's first) stays open.
export const isArrivalBlocked = (
  rules: Partial<BookingRulesConfig> | null | undefined,
  day: Date | string,
  forcedDay?: string | null,
): boolean => {
  if (!rules?.enabled) return false;
  const calendarDay = pickerDateToCalendarDay(day);
  if (!calendarDay || calendarDay === forcedDay) return false;
  const weekday = ARRIVAL_WEEKDAYS[dayjs(calendarDay).day()];
  const weekdays = (rules.arrivalBlockedWeekdays ?? []).map((name) =>
    dayText(name).toLowerCase(),
  );
  if (weekdays.includes(weekday)) return true;
  return (rules.arrivalBlockedPeriods ?? []).some((period) => {
    const start = dayText(period?.start);
    const end = dayText(period?.end) || start;
    return (
      DAY.test(start) &&
      DAY.test(end) &&
      start <= calendarDay &&
      calendarDay <= end
    );
  });
};

// A default arrival moves to the next open day, so the first search is not refused.
export const firstOpenArrival = (
  rules: Partial<BookingRulesConfig> | null | undefined,
  from: dayjs.Dayjs,
): dayjs.Dayjs => {
  for (let offset = 0; offset < 366; offset += 1) {
    const day = from.add(offset, 'day');
    if (!isArrivalBlocked(rules, day.format('YYYY-MM-DD'))) return day;
  }
  return from;
};

// A residence's default dates: the first open arrival from two weeks out, else from the window's start, whose minimum stay fits the window; null when none does.
export const projectWindowDefaultRange = (
  rules: Partial<BookingRulesConfig> | null | undefined,
  window: { start: string; end: string },
  nights: number,
  today: dayjs.Dayjs = dayjs(),
): { start: string; end: string } | null => {
  const windowStart = dayjs(window.start);
  const windowEnd = dayjs(window.end);
  const fits = (day: dayjs.Dayjs) => !day.add(nights, 'day').isAfter(windowEnd);
  const openFrom = (from: dayjs.Dayjs) => {
    for (let day = from; fits(day); day = day.add(1, 'day')) {
      if (!isArrivalBlocked(rules, day.format('YYYY-MM-DD'))) return day;
    }
    return null;
  };
  const preferred = today.add(14, 'day').startOf('day');
  const start =
    (preferred.isAfter(windowStart) ? openFrom(preferred) : null) ??
    openFrom(windowStart);
  if (!start) return null;
  return {
    start: start.format('YYYY-MM-DD'),
    end: start.add(nights, 'day').format('YYYY-MM-DD'),
  };
};
