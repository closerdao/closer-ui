import dayjs from 'dayjs';
import timezone from 'dayjs/plugin/timezone';
import utc from 'dayjs/plugin/utc';

import {
  HOST_LIST_STATUS_OPTIONS,
  MAX_BOOKINGS_TO_FETCH,
  paidStatuses,
} from '../constants';
import type { Listing } from '../types/booking';
import { instantToPropertyDay } from './booking.helpers';
import type { BookingRangeFilter } from './bookings';

dayjs.extend(utc);
dayjs.extend(timezone);

export type CalendarMode = 'month' | 'fortnight';

// A calendar date as 'YYYY-MM-DD', free of time zones and DST.
export type DayKey = string;

export type CalendarPeriod = { start: DayKey; end: DayKey };

export const CALENDAR_STATUS_OPTIONS: readonly string[] = [
  ...new Set([...paidStatuses, ...HOST_LIST_STATUS_OPTIONS]),
];

export const CALENDAR_DEFAULT_STATUSES: readonly string[] = [
  'paid',
  'checked-in',
  'checked-out',
];

// Monday.
const WEEK_STARTS_ON = 1;
const FORTNIGHT = 14;

const fromKey = (key: DayKey) => new Date(`${key}T00:00:00Z`);
const toKey = (date: Date): DayKey => date.toISOString().slice(0, 10);
const DAY_MS = 24 * 60 * 60 * 1000;
const daysBetween = (from: DayKey, to: DayKey) =>
  Math.round((fromKey(to).getTime() - fromKey(from).getTime()) / DAY_MS);

const addDays = (key: DayKey, days: number): DayKey => {
  const date = fromKey(key);
  date.setUTCDate(date.getUTCDate() + days);
  return toKey(date);
};

// The village's calendar day of `date`; the browser's when no zone is configured.
export const toDayKey = (
  date: Date | string,
  timeZone: string | undefined,
): DayKey => instantToPropertyDay(date, timeZone);

// Parsed from the date string: startOf/add on a zoned dayjs drift an hour on DST days.
const instantOn = (key: DayKey, timeZone: string | undefined, time = '00:00') =>
  (timeZone
    ? dayjs.tz(`${key} ${time}`, timeZone)
    : dayjs(`${key} ${time}`)
  ).toDate();

export const midnight = (key: DayKey, timeZone: string | undefined) =>
  instantOn(key, timeZone);

const dayOfWeek = (key: DayKey) => fromKey(key).getUTCDay();

export const isWeekend = (key: DayKey) => [0, 6].includes(dayOfWeek(key));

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
  return { start, end: addDays(start, FORTNIGHT - 1) };
};

// The anchor of the next (step 1) or previous (step -1) period.
export const shiftAnchor = (
  mode: CalendarMode,
  anchor: DayKey,
  step: 1 | -1,
): DayKey => {
  if (mode === 'fortnight') return addDays(anchor, FORTNIGHT * step);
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
  statuses: readonly string[],
): BookingRangeFilter => ({
  where: {
    status: { $in: statuses },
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

// A room of a private listing or a bed of a shared one; `number` is what roomOrBedNumbers holds.
export type CalendarUnit = { number: number; room: number; bed?: number };

export type UnitListing = Pick<
  Listing,
  '_id' | 'name' | 'private' | 'quantity' | 'beds' | 'priceDuration'
>;

export type CalendarStay = {
  id: string;
  listing: string;
  start: Date | string;
  end: Date | string;
  roomOrBedNumbers?: (number | null)[] | null;
  adults?: number | null;
};

// A stay's nights inside the period, as day columns from `offset`.
export type CalendarBar<T> = {
  booking: T;
  offset: number;
  span: number;
  continuesBefore: boolean;
  continuesAfter: boolean;
};

export type CalendarUnitRow<T> = {
  unit: CalendarUnit;
  lanes: CalendarBar<T>[][];
};

export type CalendarMatrix<T, L> = {
  groups: { listing: L; rows: CalendarUnitRow<T>[] }[];
  unassigned: CalendarBar<T>[];
};

export type DayOccupancy = { booked: number; total: number };

export type OccupancyLevel = 'low' | 'high' | 'full';

const sequence = (count: number) =>
  Array.from({ length: Math.max(0, Math.floor(count)) }, (_, i) => i + 1);

// The numbering the API assigns from: rooms 1..quantity on a private listing, beds 1..quantity*beds room by room on a shared one.
export const listingUnits = (
  listing: Pick<Listing, 'private' | 'quantity' | 'beds'>,
): CalendarUnit[] => {
  const rooms = Number(listing.quantity) || 0;
  if (listing.private) {
    return sequence(rooms || 1).map((n) => ({ number: n, room: n }));
  }
  const beds = Number(listing.beds) || 0;
  return sequence(rooms * beds).map((n) => ({
    number: n,
    room: Math.ceil(n / beds),
    bed: ((n - 1) % beds) + 1,
  }));
};

// The nights a stay holds: check-in day to the day before check-out, or its one day when it ends the day it starts.
export const stayNights = (
  stay: Pick<CalendarStay, 'start' | 'end'>,
  timeZone: string | undefined,
): CalendarPeriod => {
  const start = toDayKey(stay.start, timeZone);
  const end = toDayKey(stay.end, timeZone);
  return { start, end: end > start ? addDays(end, -1) : start };
};

const clipDays = <T>(
  booking: T,
  held: CalendarPeriod,
  period: CalendarPeriod,
): CalendarBar<T> | null => {
  if (held.end < period.start || held.start > period.end) return null;
  const from = held.start > period.start ? held.start : period.start;
  const to = held.end < period.end ? held.end : period.end;
  return {
    booking,
    offset: daysBetween(period.start, from),
    span: daysBetween(from, to) + 1,
    continuesBefore: held.start < period.start,
    continuesAfter: held.end > period.end,
  };
};

export const clipToPeriod = <T extends Pick<CalendarStay, 'start' | 'end'>>(
  booking: T,
  period: CalendarPeriod,
  timeZone: string | undefined,
): CalendarBar<T> | null =>
  clipDays(booking, stayNights(booking, timeZone), period);

const byPlacement = <T extends { id: string }>(
  a: CalendarBar<T>,
  b: CalendarBar<T>,
) =>
  a.offset - b.offset ||
  (a.booking.id < b.booking.id ? -1 : a.booking.id > b.booking.id ? 1 : 0);

// Bars stacked into the fewest lanes where none overlap, each lane left to right.
export const packLanes = <T extends { id: string }>(
  bars: CalendarBar<T>[],
): CalendarBar<T>[][] => {
  const lanes: CalendarBar<T>[][] = [];
  [...bars].sort(byPlacement).forEach((bar) => {
    const lane = lanes.find((l) => {
      const last = l[l.length - 1];
      return last.offset + last.span <= bar.offset;
    });
    if (lane) lane.push(bar);
    else lanes.push([bar]);
  });
  return lanes;
};

// Marks an event made on the calendar only to close dates, so the calendar may delete it.
export const CALENDAR_BLOCK_CATEGORY = 'booking-block';

export type CalendarBlock = {
  id: string;
  name: string;
  slug?: string;
  start: Date | string;
  end: Date | string;
  removable: boolean;
};

// The days a blocking event closes: the API closes each day whose check-in falls before the event's end.
export const blockedDays = (
  block: Pick<CalendarBlock, 'start' | 'end'>,
  timeZone: string | undefined,
): CalendarPeriod => {
  const start = toDayKey(block.start, timeZone);
  const end = toDayKey(new Date(new Date(block.end).getTime() - 1), timeZone);
  return { start, end: end > start ? end : start };
};

export const blockLanes = (
  blocks: CalendarBlock[],
  period: CalendarPeriod,
  timeZone: string | undefined,
): CalendarBar<CalendarBlock>[][] =>
  packLanes(
    blocks.flatMap(
      (block) => clipDays(block, blockedDays(block, timeZone), period) ?? [],
    ),
  );

// Noon keeps the start on its day in UTC too, where the API compares days; the end is the next midnight.
export const blockInstants = (
  days: CalendarPeriod,
  timeZone: string | undefined,
) => ({
  start: instantOn(days.start, timeZone, '12:00').toISOString(),
  end: midnight(addDays(days.end, 1), timeZone).toISOString(),
});

// Rows per room or bed; a stay with no number matching a row, or of an unknown listing, is unassigned, never placed by guess.
export const buildCalendarMatrix = <
  T extends CalendarStay,
  L extends UnitListing,
>(
  listings: L[],
  bookings: T[],
  period: CalendarPeriod,
  timeZone: string | undefined,
  listingId = '',
): CalendarMatrix<T, L> => {
  const shown = listingId
    ? listings.filter((listing) => listing._id === listingId)
    : listings;
  const groups = shown.map((listing) => ({
    listing,
    units: listingUnits(listing),
    bars: new Map<number, CalendarBar<T>[]>(),
  }));
  const groupsById = new Map(groups.map((g) => [g.listing._id, g]));
  const unassigned: CalendarBar<T>[] = [];

  bookings.forEach((booking) => {
    const group = groupsById.get(booking.listing);
    const bar = clipToPeriod(booking, period, timeZone);
    if (!bar) return;
    if (!group) {
      if (!listingId) unassigned.push(bar);
      return;
    }
    const numbers = new Set(
      (booking.roomOrBedNumbers ?? []).filter(
        (n): n is number =>
          typeof n === 'number' &&
          Number.isInteger(n) &&
          n >= 1 &&
          n <= group.units.length,
      ),
    );
    if (numbers.size === 0) unassigned.push(bar);
    numbers.forEach((n) => {
      const bars = group.bars.get(n) ?? [];
      bars.push(bar);
      group.bars.set(n, bars);
    });
  });

  return {
    groups: groups.map(({ listing, units, bars }) => ({
      listing,
      rows: units.map((unit) => ({
        unit,
        lanes: packLanes(bars.get(unit.number) ?? []),
      })),
    })),
    unassigned: unassigned.sort(byPlacement),
  };
};

// A lane as table cells: one per free day, one per bar spanning its days.
export const laneCells = <T>(
  lane: CalendarBar<T>[],
  dayCount: number,
): ({ bar: CalendarBar<T> } | { day: number })[] => {
  const cells: ({ bar: CalendarBar<T> } | { day: number })[] = [];
  let day = 0;
  lane.forEach((bar) => {
    while (day < bar.offset) cells.push({ day: day++ });
    cells.push({ bar });
    day = bar.offset + bar.span;
  });
  while (day < dayCount) cells.push({ day: day++ });
  return cells;
};

const coversDay = <T>(bar: CalendarBar<T>, day: number) =>
  bar.offset <= day && day < bar.offset + bar.span;

const covers = <T>(lanes: CalendarBar<T>[][], day: number) =>
  lanes.some((lane) => lane.some((bar) => coversDay(bar, day)));

// The rooms or beds a stay with no row takes, as the API counts them.
const placesTaken = (stay: CalendarStay, listing: UnitListing) =>
  stay.roomOrBedNumbers?.length ||
  (listing.private ? 1 : Number(stay.adults) || 1);

// Rooms or beds taken each day per listing, unassigned stays included, capped at its rows; hourly listings have no numbered beds so count in neither.
export const dailyOccupancy = <T extends CalendarStay, L extends UnitListing>(
  matrix: CalendarMatrix<T, L>,
  dayCount: number,
): DayOccupancy[] => {
  const counted = matrix.groups
    .filter(({ listing }) => listing.priceDuration !== 'hour')
    .map(({ listing, rows }) => ({
      listing,
      rows,
      unassigned: matrix.unassigned.filter(
        (bar) => bar.booking.listing === listing._id,
      ),
    }));
  return Array.from({ length: dayCount }, (_, day) =>
    counted.reduce(
      (sum, { listing, rows, unassigned }) => {
        const booked =
          rows.filter((row) => covers(row.lanes, day)).length +
          unassigned
            .filter((bar) => coversDay(bar, day))
            .reduce((n, bar) => n + placesTaken(bar.booking, listing), 0);
        return {
          booked: sum.booked + Math.min(booked, rows.length),
          total: sum.total + rows.length,
        };
      },
      { booked: 0, total: 0 },
    ),
  );
};

export const occupancyLevel = ({
  booked,
  total,
}: DayOccupancy): OccupancyLevel => {
  if (total > 0 && booked >= total) return 'full';
  return booked > 0 && booked * 2 >= total ? 'high' : 'low';
};

export type DayEntry<T, L> = { listing: L; unit: CalendarUnit; booking: T };

// Each room or bed with a stay on the day, in row order.
export const dayEntries = <T, L>(
  matrix: CalendarMatrix<T, L>,
  day: number,
): DayEntry<T, L>[] =>
  matrix.groups.flatMap(({ listing, rows }) =>
    rows.flatMap(({ unit, lanes }) =>
      lanes.flatMap((lane) =>
        lane
          .filter((bar) => coversDay(bar, day))
          .map((bar) => ({ listing, unit, booking: bar.booking })),
      ),
    ),
  );

export type ListingGroup<T, L> = CalendarMatrix<T, L>['groups'][number] & {
  booked: number;
  total: number;
  isOpen: boolean;
};

// Each listing with its rooms or beds holding a stay in the period; open when it has one, unless toggled.
export const listingGroups = <T, L extends { _id: string }>(
  matrix: CalendarMatrix<T, L>,
  toggled: Record<string, boolean>,
  hideEmpty: boolean,
): ListingGroup<T, L>[] =>
  matrix.groups
    .map((group) => {
      const booked = group.rows.filter((row) => row.lanes.length > 0).length;
      return {
        ...group,
        booked,
        total: group.rows.length,
        isOpen: toggled[group.listing._id] ?? booked > 0,
      };
    })
    .filter((group) => !hideEmpty || group.booked > 0);

export type DayListRow<T, L> =
  | { day: number; entries: DayEntry<T, L>[] }
  | { from: number; to: number };

// Days in order, each run of days with no stay folded into one row unless the day is in `shown`.
export const dayListRows = <T, L>(
  matrix: CalendarMatrix<T, L>,
  occupancy: DayOccupancy[],
  days: DayKey[],
  shown: readonly DayKey[],
): DayListRow<T, L>[] =>
  days.reduce<DayListRow<T, L>[]>((rows, day, index) => {
    const entries = dayEntries(matrix, index);
    const last = rows[rows.length - 1];
    if (
      shown.includes(day) ||
      entries.length > 0 ||
      occupancy[index].booked > 0
    ) {
      rows.push({ day: index, entries });
    } else if (last && 'from' in last) {
      last.to = index;
    } else {
      rows.push({ from: index, to: index });
    }
    return rows;
  }, []);
