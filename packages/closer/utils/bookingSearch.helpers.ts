import dayjs from 'dayjs';
import customParseFormat from 'dayjs/plugin/customParseFormat';

dayjs.extend(customParseFormat);

// Day formats are tried before month formats so `03/2026` is read as a month
// rather than failing as a malformed day.
const DAY_FORMATS = [
  'YYYY-MM-DD',
  'DD/MM/YYYY',
  'D/M/YYYY',
  'DD-MM-YYYY',
  'DD.MM.YYYY',
  'DD/MM',
  'D/M',
];

const MONTH_FORMATS = ['YYYY-MM', 'MM/YYYY', 'MMMM YYYY', 'MMM YYYY', 'MMMM'];

export interface BookingSearchDateRange {
  from: Date;
  to: Date;
}

export interface BookingSearchRow {
  _id?: string | null;
  guestName?: string | null;
  guestEmail?: string | null;
  listingName?: string | null;
  status?: string | null;
  start?: string | number | Date | null;
  end?: string | number | Date | null;
}

/**
 * Reads a search term as a date, returning the range it covers: a single day
 * for `2026-03-12` or `12/03/2026`, the whole month for `2026-03` or `March`.
 * Formats without a year fall back to the current year.
 */
export function parseBookingSearchDate(
  term: string,
): BookingSearchDateRange | null {
  const trimmed = term.trim();
  if (!trimmed) {
    return null;
  }

  for (const format of DAY_FORMATS) {
    const parsed = dayjs(trimmed, format, true);
    if (parsed.isValid()) {
      return {
        from: parsed.startOf('day').toDate(),
        to: parsed.endOf('day').toDate(),
      };
    }
  }

  for (const format of MONTH_FORMATS) {
    const parsed = dayjs(trimmed, format, true);
    if (parsed.isValid()) {
      return {
        from: parsed.startOf('month').toDate(),
        to: parsed.endOf('month').toDate(),
      };
    }
  }

  return null;
}

// Matches a row held in memory (the current-bookings tables) by text or date.
export function matchesBookingSearchTerm(
  row: BookingSearchRow,
  term: string,
): boolean {
  const trimmed = term.trim();
  if (!trimmed) {
    return true;
  }

  const needle = trimmed.toLowerCase();
  const fields = [
    row.guestName,
    row.guestEmail,
    row.listingName,
    row.status,
    row._id,
  ];

  if (
    fields.some(
      (field) =>
        typeof field === 'string' && field.toLowerCase().includes(needle),
    )
  ) {
    return true;
  }

  const dateRange = parseBookingSearchDate(trimmed);
  if (dateRange && row.start != null && row.end != null) {
    const start = new Date(row.start).getTime();
    const end = new Date(row.end).getTime();
    if (!Number.isNaN(start) && !Number.isNaN(end)) {
      return start <= dateRange.to.getTime() && end >= dateRange.from.getTime();
    }
  }

  return false;
}
