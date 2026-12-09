import dayjs from 'dayjs';

import {
  CalendarMode,
  PlacedBooking,
  bookingsInPeriodFilter,
  getPeriod,
  gridDays,
  periodDays,
  placeBookings,
  shiftAnchor,
} from '../bookingCalendar.helpers';

const local = (key: string, time = '12:00') =>
  dayjs(`${key}T${time}`).toISOString();

describe('getPeriod', () => {
  it.each<[CalendarMode, string, string, string]>([
    ['month', '2026-12-09', '2026-12-01', '2026-12-31'],
    ['month', '2026-01-01', '2026-01-01', '2026-01-31'],
    ['month', '2026-02-28', '2026-02-01', '2026-02-28'],
    ['month', '2028-02-10', '2028-02-01', '2028-02-29'],
    ['month', '2026-04-30', '2026-04-01', '2026-04-30'],
    ['week', '2026-12-09', '2026-12-07', '2026-12-13'],
    ['week', '2026-12-07', '2026-12-07', '2026-12-13'],
    ['week', '2026-12-13', '2026-12-07', '2026-12-13'],
    ['week', '2026-05-01', '2026-04-27', '2026-05-03'],
    ['week', '2027-01-01', '2026-12-28', '2027-01-03'],
    ['week', '2026-03-29', '2026-03-23', '2026-03-29'],
    ['week', '2026-10-25', '2026-10-19', '2026-10-25'],
    ['week', '2026-03-08', '2026-03-02', '2026-03-08'],
  ])('%s of %s runs %s to %s', (mode, anchor, start, end) => {
    expect(getPeriod(mode, anchor)).toEqual({ mode, start, end });
  });

  it('starts a week on Sunday when asked', () => {
    expect(getPeriod('week', '2026-12-09', 0)).toMatchObject({
      start: '2026-12-06',
      end: '2026-12-12',
    });
  });
});

describe('shiftAnchor', () => {
  it.each<[CalendarMode, string, 1 | -1, string]>([
    ['month', '2026-12-09', 1, '2027-01-01'],
    ['month', '2027-01-15', -1, '2026-12-01'],
    ['month', '2026-01-31', 1, '2026-02-01'],
    ['month', '2026-03-31', -1, '2026-02-01'],
    ['week', '2026-12-30', 1, '2027-01-06'],
    ['week', '2027-01-02', -1, '2026-12-26'],
    ['week', '2026-03-25', 1, '2026-04-01'],
  ])('%s %s by %i is %s', (mode, anchor, step, expected) => {
    expect(shiftAnchor(mode, anchor, step)).toBe(expected);
  });
});

describe('periodDays', () => {
  it.each([
    ['2026-03-29', '2026-03-23', '2026-03-29'],
    ['2026-10-25', '2026-10-19', '2026-10-25'],
    ['2026-12-31', '2026-12-28', '2027-01-03'],
  ])('the week of %s has seven consecutive days', (anchor, first, last) => {
    const days = periodDays(getPeriod('week', anchor));
    expect(days).toHaveLength(7);
    expect(days[0]).toBe(first);
    expect(days[6]).toBe(last);
    expect(new Set(days).size).toBe(7);
  });

  it.each([
    ['2026-03-01', 31],
    ['2026-10-01', 31],
    ['2026-02-01', 28],
    ['2028-02-01', 29],
  ])('the month of %s has %i days', (anchor, count) => {
    expect(periodDays(getPeriod('month', anchor))).toHaveLength(count);
  });
});

describe('gridDays', () => {
  it.each([
    // December 2026 starts on a Tuesday and ends on a Thursday.
    ['2026-12-01', 1, 3, 35],
    // February 2021 starts on a Monday and is exactly four weeks.
    ['2021-02-01', 0, 0, 28],
    // August 2026 starts on a Saturday and ends on a Monday.
    ['2026-08-01', 5, 6, 42],
  ])(
    'pads the month of %s with %i before and %i after',
    (anchor, lead, trail, size) => {
      const days = gridDays(getPeriod('month', anchor));
      expect(days).toHaveLength(size);
      expect(days.slice(0, lead).every((d) => d === null)).toBe(true);
      expect(days[lead]).toBe(anchor);
      expect(days.slice(size - trail).every((d) => d === null)).toBe(true);
      expect(days[size - trail - 1]).not.toBeNull();
    },
  );

  it('leaves a week unpadded', () => {
    expect(gridDays(getPeriod('week', '2026-12-09'))).not.toContain(null);
  });
});

describe('bookingsInPeriodFilter', () => {
  it.each<[CalendarMode, string, string, string]>([
    ['month', '2026-12-09', '2026-12-01', '2026-12-31'],
    ['week', '2026-12-31', '2026-12-28', '2027-01-03'],
    ['week', '2026-03-29', '2026-03-23', '2026-03-29'],
    ['week', '2026-10-25', '2026-10-19', '2026-10-25'],
  ])(
    'asks for %s of %s: bookings overlapping %s to %s',
    (mode, anchor, first, last) => {
      const { where, limit } = bookingsInPeriodFilter(getPeriod(mode, anchor));
      expect(where.status?.$in).toEqual(['paid', 'checked-in', 'checked-out']);
      const [startClause, endClause] = where.$and ?? [];
      expect(
        dayjs(startClause.start?.$lte).format('YYYY-MM-DD HH:mm:ss.SSS'),
      ).toBe(`${last} 23:59:59.999`);
      expect(dayjs(endClause.end?.$gte).format('YYYY-MM-DD HH:mm:ss.SSS')).toBe(
        `${first} 00:00:00.000`,
      );
      expect(limit).toBeGreaterThan(0);
    },
  );
});

describe('placeBookings', () => {
  const week = getPeriod('week', '2026-12-09');
  const booking = (id: string, start: string, end: string) => ({
    id,
    start: local(start),
    end: local(end),
  });
  const cells = (
    placed: Record<string, PlacedBooking<{ id: string }>[]>,
    id: string,
  ) =>
    Object.entries(placed)
      .filter(([, list]) => list.some((p) => p.booking.id === id))
      .map(([day, list]) => {
        const p = list.find((x) => x.booking.id === id)!;
        return `${day}${p.continuesFromPrevious ? '<' : ''}${p.continuesToNext ? '>' : ''}`;
      })
      .sort();

  it.each([
    [
      'inside the week',
      '2026-12-08',
      '2026-12-10',
      ['2026-12-08>', '2026-12-09<>', '2026-12-10<'],
    ],
    ['on one day', '2026-12-09', '2026-12-09', ['2026-12-09']],
    [
      'from before the week',
      '2026-12-01',
      '2026-12-08',
      ['2026-12-07<>', '2026-12-08<'],
    ],
    [
      'past the week',
      '2026-12-12',
      '2026-12-20',
      ['2026-12-12>', '2026-12-13<>'],
    ],
    [
      'across the whole week',
      '2026-11-30',
      '2026-12-31',
      [
        '2026-12-07<>',
        '2026-12-08<>',
        '2026-12-09<>',
        '2026-12-10<>',
        '2026-12-11<>',
        '2026-12-12<>',
        '2026-12-13<>',
      ],
    ],
    ['outside the week', '2026-12-14', '2026-12-16', []],
    ['ending before it starts', '2026-12-09', '2026-12-08', ['2026-12-09']],
  ])('places a booking %s', (_, start, end, expected) => {
    expect(cells(placeBookings([booking('b', start, end)], week), 'b')).toEqual(
      expected,
    );
  });

  it('places a stay across a month and year boundary', () => {
    const december = getPeriod('month', '2026-12-01');
    const january = getPeriod('month', '2027-01-01');
    const stay = booking('b', '2026-12-30', '2027-01-02');
    expect(cells(placeBookings([stay], december), 'b')).toEqual([
      '2026-12-30>',
      '2026-12-31<>',
    ]);
    expect(cells(placeBookings([stay], january), 'b')).toEqual([
      '2027-01-01<>',
      '2027-01-02<',
    ]);
  });

  it.each([
    ['European spring', '2026-03-29'],
    ['European autumn', '2026-10-25'],
    ['US spring', '2026-03-08'],
    ['US autumn', '2026-11-01'],
  ])('covers every day of the %s clock-change week', (_, sunday) => {
    const period = getPeriod('week', sunday);
    const stay = {
      id: 'b',
      start: local(period.start, '00:00'),
      end: local(period.end, '23:00'),
    };
    expect(Object.keys(placeBookings([stay], period)).sort()).toEqual(
      periodDays(period),
    );
  });

  it('orders a day by arrival', () => {
    const placed = placeBookings(
      [
        booking('late', '2026-12-09', '2026-12-10'),
        booking('early', '2026-12-01', '2026-12-10'),
      ],
      week,
    );
    expect(placed['2026-12-09'].map((p) => p.booking.id)).toEqual([
      'early',
      'late',
    ]);
  });
});
