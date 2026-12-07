import dayjs from 'dayjs';

import {
  matchesBookingSearchTerm,
  parseBookingSearchDate,
} from '../bookingSearch.helpers';

const BOOKING_ID = '63fc8e8910354e3f945e249a';

describe('parseBookingSearchDate', () => {
  it('parses an ISO day into a single-day range', () => {
    const range = parseBookingSearchDate('2026-03-12');
    expect(range).not.toBeNull();
    expect(dayjs(range!.from).format('YYYY-MM-DD HH:mm')).toBe(
      '2026-03-12 00:00',
    );
    expect(dayjs(range!.to).format('YYYY-MM-DD HH:mm')).toBe(
      '2026-03-12 23:59',
    );
  });

  it('reads slashed dates as day/month', () => {
    const range = parseBookingSearchDate('12/03/2026');
    expect(dayjs(range!.from).format('YYYY-MM-DD')).toBe('2026-03-12');
  });

  it('defaults a year-less day to the current year', () => {
    const range = parseBookingSearchDate('12/03');
    expect(dayjs(range!.from).format('MM-DD')).toBe('03-12');
    expect(dayjs(range!.from).year()).toBe(dayjs().year());
  });

  it('expands a month to the whole month', () => {
    const range = parseBookingSearchDate('2026-03');
    expect(dayjs(range!.from).format('YYYY-MM-DD')).toBe('2026-03-01');
    expect(dayjs(range!.to).format('YYYY-MM-DD')).toBe('2026-03-31');
  });

  it('accepts a month name', () => {
    const range = parseBookingSearchDate('March');
    expect(dayjs(range!.from).format('MM-DD')).toBe('03-01');
  });

  it('returns null for a name', () => {
    expect(parseBookingSearchDate('Ana Silva')).toBeNull();
    expect(parseBookingSearchDate('')).toBeNull();
  });
});

describe('matchesBookingSearchTerm', () => {
  const row = {
    _id: BOOKING_ID,
    guestName: 'Ana Silva',
    guestEmail: 'ana@example.com',
    listingName: 'Glamping tent',
    status: 'paid',
    start: '2026-03-10T14:00:00.000Z',
    end: '2026-03-15T11:00:00.000Z',
  };

  it('keeps every row for an empty term', () => {
    expect(matchesBookingSearchTerm(row, '   ')).toBe(true);
  });

  it('matches first name, last name and full name', () => {
    expect(matchesBookingSearchTerm(row, 'Ana')).toBe(true);
    expect(matchesBookingSearchTerm(row, 'Silva')).toBe(true);
    expect(matchesBookingSearchTerm(row, 'ana silva')).toBe(true);
  });

  it('matches partial names case-insensitively', () => {
    expect(matchesBookingSearchTerm(row, 'sil')).toBe(true);
  });

  it('matches email, listing, status and id', () => {
    expect(matchesBookingSearchTerm(row, 'ana@example')).toBe(true);
    expect(matchesBookingSearchTerm(row, 'glamping')).toBe(true);
    expect(matchesBookingSearchTerm(row, 'paid')).toBe(true);
    expect(matchesBookingSearchTerm(row, BOOKING_ID)).toBe(true);
  });

  it('matches a date inside the stay, not outside it', () => {
    expect(matchesBookingSearchTerm(row, '2026-03-12')).toBe(true);
    expect(matchesBookingSearchTerm(row, '2026-03-20')).toBe(false);
  });

  it('rejects a non-matching term', () => {
    expect(matchesBookingSearchTerm(row, 'Bruno')).toBe(false);
  });
});
