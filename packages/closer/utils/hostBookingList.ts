import dayjs from 'dayjs';
import timezone from 'dayjs/plugin/timezone';
import utc from 'dayjs/plugin/utc';

import {
  HOST_LIST_DEFAULT_STATUSES,
  HOST_LIST_STATUS_OPTIONS,
} from '../constants';
import type { HostListInput } from './bookings';

dayjs.extend(utc);
dayjs.extend(timezone);

export type DateMode = 'staying' | 'arriving' | 'departing';
export type SortKey = 'created' | 'upcoming' | 'start' | 'end';
export type SortDirection = 'asc' | 'desc';
export type HostBookingType = NonNullable<HostListInput['type']>;
export type Presence = NonNullable<HostListInput['presence']>;

export const HOST_BOOKING_TYPES = [
  'volunteer',
  'residency',
  'event',
  'stay',
] as const satisfies readonly HostBookingType[];

export const PRESENCE_OPTIONS = [
  'not-checked-in',
  'checked-in',
  'checked-out',
] as const satisfies readonly Presence[];

// Bookings checked in by the old flow have these statuses in place of a paid status.
const LEGACY_PRESENCE_STATUSES = ['checked-in', 'checked-out'];
const PAID_STATUSES = ['paid', 'tokens-staked', 'credits-paid'];

// Calendar days as `YYYY-MM-DD`; `to` equals `from` for a single day.
export interface DayRange {
  from: string;
  to: string;
}

export interface HostListFilters {
  statuses: string[];
  types: HostBookingType[];
  presence: Presence | null;
  event: { id: string; name: string } | null;
  dateMode: DateMode;
  dateRange: DayRange | null;
  sort: { key: SortKey; direction: SortDirection };
}

export const DEFAULT_HOST_LIST_FILTERS: HostListFilters = {
  statuses: [...HOST_LIST_DEFAULT_STATUSES],
  types: [],
  presence: null,
  event: null,
  dateMode: 'staying',
  dateRange: null,
  sort: { key: 'created', direction: 'desc' },
};

const FULL_BOOKING_ID = /^[a-f\d]{24}$/i;

// A whole booking id is unambiguous, so it is looked up on its own.
export const exactBookingId = (search: string | undefined): string | null => {
  const term = search?.trim() ?? '';
  return FULL_BOOKING_ID.test(term) ? term.toLowerCase() : null;
};

const ALL_STATUSES: readonly string[] = HOST_LIST_STATUS_OPTIONS;

export const isEveryStatus = (statuses: readonly string[]) =>
  ALL_STATUSES.every((status) => statuses.includes(status));

// Anything narrowing the list beyond the search; an exact id ignores all of it.
export const hasNarrowingFilters = (filters: HostListFilters) =>
  !isEveryStatus(filters.statuses) ||
  filters.types.length > 0 ||
  filters.presence !== null ||
  filters.event !== null ||
  filters.dateRange !== null;

// Everything the "Clear all" and "Search all bookings" actions drop; sort stays.
export const clearedFilters = (filters: HostListFilters): HostListFilters => ({
  ...filters,
  statuses: [...ALL_STATUSES],
  types: [],
  presence: null,
  event: null,
  dateRange: null,
});

// Midnight is parsed from the date string: startOf/add on a zoned dayjs drift an hour on DST days.
const midnight = (value: string, timeZone?: string): Date =>
  (timeZone ? dayjs.tz(value, timeZone) : dayjs(value)).toDate();

const nextDay = (value: string): string =>
  dayjs.utc(value).add(1, 'day').format('YYYY-MM-DD');

export const todayIn = (timeZone?: string): string =>
  (timeZone ? dayjs().tz(timeZone) : dayjs()).format('YYYY-MM-DD');

type DateInput = Pick<
  HostListInput,
  'startAfter' | 'startBefore' | 'endAfter' | 'endBefore' | 'staying'
>;

// Staying is matched on the API's calendar days; the other bounds are inclusive, 00:00 to 23:59:59.999.
export const dateRangeInput = (
  mode: DateMode,
  range: DayRange,
  timeZone?: string,
): DateInput => {
  if (mode === 'staying') return { staying: { ...range } };
  const from = midnight(range.from, timeZone).toISOString();
  const to = new Date(
    midnight(nextDay(range.to), timeZone).getTime() - 1,
  ).toISOString();
  return mode === 'arriving'
    ? { startAfter: from, startBefore: to }
    : { endAfter: from, endBefore: to };
};

export const sortForMode = (mode: DateMode): HostListFilters['sort'] => ({
  key: mode === 'departing' ? 'end' : 'start',
  direction: 'asc',
});

const later = (a: DateInput['endAfter'], b: string) =>
  a !== undefined && new Date(a).getTime() > new Date(b).getTime() ? a : b;

interface InputOptions {
  search?: string;
  page: number;
  limit: number;
  // `YYYY-MM-DD`, so the query stays the same all day.
  today: string;
  timeZone?: string;
}

export const hostListInput = (
  filters: HostListFilters,
  { search, page, limit, today, timeZone }: InputOptions,
): HostListInput => {
  const id = exactBookingId(search);
  if (id) return { search: id, limit, page };

  const dates: DateInput = filters.dateRange
    ? dateRangeInput(filters.dateMode, filters.dateRange, timeZone)
    : {};
  const { key, direction } = filters.sort;
  if (key === 'upcoming') {
    dates.endAfter = later(
      dates.endAfter,
      midnight(today, timeZone).toISOString(),
    );
  }
  const field = key === 'upcoming' ? 'start' : key;
  const sortBy =
    key !== 'upcoming' && direction === 'desc' ? `-${field}` : field;

  return {
    ...(!isEveryStatus(filters.statuses) && {
      statuses: filters.statuses.some((status) =>
        PAID_STATUSES.includes(status),
      )
        ? [...filters.statuses, ...LEGACY_PRESENCE_STATUSES]
        : [...filters.statuses],
    }),
    ...(filters.types.length > 0 && { types: [...filters.types] }),
    ...(filters.presence && { presence: filters.presence }),
    ...(filters.event && { eventId: filters.event.id }),
    ...dates,
    ...(search && { search }),
    limit,
    sortBy,
    page,
  };
};

// The next selection after clicking `clicked`: one day, then a range, then a new day.
export const nextDayRange = (
  range: DayRange | null,
  clicked: string,
): DayRange => {
  if (!range || range.from !== range.to) return { from: clicked, to: clicked };
  if (clicked < range.from) return { from: clicked, to: range.from };
  return { from: range.from, to: clicked };
};

export const formatDayRange = ({ from, to }: DayRange): string => {
  const start = dayjs(from);
  const end = dayjs(to);
  if (from === to) return start.format('D MMM');
  if (start.isSame(end, 'month')) {
    return `${start.format('D')}–${end.format('D MMM')}`;
  }
  return `${start.format('D MMM')} – ${end.format('D MMM')}`;
};
