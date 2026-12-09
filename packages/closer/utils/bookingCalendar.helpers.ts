import dayjs from 'dayjs';
import timezone from 'dayjs/plugin/timezone';
import utc from 'dayjs/plugin/utc';

import { MAX_BOOKINGS_TO_FETCH } from '../constants';
import { getPropertyCalendarDay } from './booking.helpers';
import type { BookingRangeFilter } from './bookings';

dayjs.extend(utc);
dayjs.extend(timezone);

export type CalendarMode = 'month' | 'week';

// A calendar date as 'YYYY-MM-DD', free of time zones and DST.
export type DayKey = string;

export type CalendarPeriod = { start: DayKey; end: DayKey };

export const CALENDAR_BOOKING_STATUSES = [
  'paid',
  'checked-in',
  'checked-out',
] as const;

// Monday.
const WEEK_STARTS_ON = 1;

const fromKey = (key: DayKey) => new Date(`${key}T00:00:00Z`);
const toKey = (date: Date): DayKey => date.toISOString().slice(0, 10);

export const addDays = (key: DayKey, days: number): DayKey => {
  const date = fromKey(key);
  date.setUTCDate(date.getUTCDate() + days);
  return toKey(date);
};

// The village's calendar day of `date`; the browser's when no zone is configured.
export const toDayKey = (
  date: Date | string,
  timeZone: string | undefined,
): DayKey => getPropertyCalendarDay(timeZone, date);

// Parsed from the date string: startOf/add on a zoned dayjs drift an hour on DST days.
const midnight = (key: DayKey, timeZone: string | undefined) =>
  (timeZone ? dayjs.tz(key, timeZone) : dayjs(key)).toDate();

export const dayOfWeek = (key: DayKey) => fromKey(key).getUTCDay();

export const getPeriod = (
  mode: CalendarMode,
  anchor: DayKey,
): CalendarPeriod => {
  if (mode === 'month') {
    const date = fromKey(anchor);
    const lastDay = new Date(
      Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0),
    );
    return { start: `${anchor.slice(0, 7)}-01`, end: toKey(lastDay) };
  }
  const start = addDays(
    anchor,
    -((dayOfWeek(anchor) - WEEK_STARTS_ON + 7) % 7),
  );
  return { start, end: addDays(start, 6) };
};

// The anchor of the next (step 1) or previous (step -1) period.
export const shiftAnchor = (
  mode: CalendarMode,
  anchor: DayKey,
  step: 1 | -1,
): DayKey => {
  if (mode === 'week') return addDays(anchor, 7 * step);
  const date = fromKey(anchor);
  return toKey(
    new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + step, 1)),
  );
};

export const periodDays = ({ start, end }: CalendarPeriod): DayKey[] => {
  const days: DayKey[] = [];
  for (let day = start; day <= end; day = addDays(day, 1)) days.push(day);
  return days;
};

// The period's days padded with nulls to whole weeks, for a seven-column grid.
export const gridDays = (period: CalendarPeriod): (DayKey | null)[] => {
  const days = periodDays(period);
  const lead = (dayOfWeek(period.start) - WEEK_STARTS_ON + 7) % 7;
  const trail = (7 - ((lead + days.length) % 7)) % 7;
  return [...Array(lead).fill(null), ...days, ...Array(trail).fill(null)];
};

// Bookings overlapping the period's village days: start <= periodEnd AND end >= periodStart.
export const bookingsInPeriodFilter = (
  period: CalendarPeriod,
  timeZone: string | undefined,
): BookingRangeFilter => ({
  where: {
    status: { $in: CALENDAR_BOOKING_STATUSES },
    $and: [
      {
        start: {
          $lte: new Date(
            midnight(addDays(period.end, 1), timeZone).getTime() - 1,
          ),
        },
      },
      { end: { $gte: midnight(period.start, timeZone) } },
    ],
  },
  limit: MAX_BOOKINGS_TO_FETCH,
});

export type PlacedBooking<T> = {
  booking: T;
  continuesFromPrevious: boolean;
  continuesToNext: boolean;
};

// Each booking in every day cell it covers within the period, its last day included; a day lists them by start, then id, so a stay keeps its order.
export const placeBookings = <
  T extends { id: string; start: Date | string; end: Date | string },
>(
  bookings: T[],
  period: CalendarPeriod,
  timeZone: string | undefined,
): Record<DayKey, PlacedBooking<T>[]> => {
  const byDay: Record<DayKey, PlacedBooking<T>[]> = {};
  const spans = bookings
    .map((booking) => {
      const first = toDayKey(booking.start, timeZone);
      const last = toDayKey(booking.end, timeZone);
      return {
        booking,
        startsAt: new Date(booking.start).getTime(),
        first,
        last: last < first ? first : last,
      };
    })
    .sort(
      (a, b) =>
        a.startsAt - b.startsAt ||
        (a.booking.id < b.booking.id
          ? -1
          : a.booking.id > b.booking.id
            ? 1
            : 0),
    );

  spans.forEach(({ booking, first, last }) => {
    const from = first > period.start ? first : period.start;
    const to = last < period.end ? last : period.end;
    for (let day = from; day <= to; day = addDays(day, 1)) {
      (byDay[day] ??= []).push({
        booking,
        continuesFromPrevious: day > first,
        continuesToNext: day < last,
      });
    }
  });
  return byDay;
};
