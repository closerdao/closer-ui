import {
  CalendarMode,
  PlacedBooking,
  bookingsInPeriodFilter,
  getPeriod,
  gridDays,
  periodDays,
  placeBookings,
  shiftAnchor,
  toDayKey,
} from '../bookingCalendar.helpers';

const LISBON = 'Europe/Lisbon';
const LOS_ANGELES = 'America/Los_Angeles';

// Lisbon is on UTC in winter and UTC+1 in summer.
const lisbon = (key: string, time = '12:00') => {
  const summer = key >= '2026-03-29' && key < '2026-10-25';
  return new Date(`${key}T${time}:00${summer ? '+01:00' : 'Z'}`).toISOString();
};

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
    expect(getPeriod(mode, anchor)).toEqual({ start, end });
  });
});

describe('toDayKey', () => {
  it.each([
    ['2026-12-09T23:30:00Z', LISBON, '2026-12-09'],
    ['2026-07-09T23:30:00Z', LISBON, '2026-07-10'],
    ['2026-12-10T07:30:00Z', LOS_ANGELES, '2026-12-09'],
    ['2026-12-09T15:30:00Z', 'Asia/Tokyo', '2026-12-10'],
  ])('%s is %s in %s', (instant, timeZone, day) => {
    expect(toDayKey(instant, timeZone)).toBe(day);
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
    'asks for %s of %s: bookings overlapping %s to %s in Lisbon',
    (mode, anchor, first, last) => {
      const { where, limit } = bookingsInPeriodFilter(
        getPeriod(mode, anchor),
        LISBON,
      );
      expect(where.status?.$in).toEqual(['paid', 'checked-in', 'checked-out']);
      const [startClause, endClause] = where.$and ?? [];
      expect(endClause.end?.$gte).toEqual(new Date(lisbon(first, '00:00')));
      expect(startClause.start?.$lte).toEqual(
        new Date(new Date(lisbon(last, '23:59')).getTime() + 59_999),
      );
      expect(limit).toBeGreaterThan(0);
    },
  );

  it.each([
    [
      LISBON,
      '2026-03-01',
      '2026-03-01T00:00:00.000Z',
      '2026-03-31T22:59:59.999Z',
    ],
    [
      LISBON,
      '2026-10-01',
      '2026-09-30T23:00:00.000Z',
      '2026-10-31T23:59:59.999Z',
    ],
    [
      LOS_ANGELES,
      '2026-03-01',
      '2026-03-01T08:00:00.000Z',
      '2026-04-01T06:59:59.999Z',
    ],
    [
      LOS_ANGELES,
      '2026-11-01',
      '2026-11-01T07:00:00.000Z',
      '2026-12-01T07:59:59.999Z',
    ],
  ])(
    'bounds the month of %s %s at its local midnights',
    (timeZone, anchor, from, to) => {
      const { where } = bookingsInPeriodFilter(
        getPeriod('month', anchor),
        timeZone,
      );
      const [startClause, endClause] = where.$and ?? [];
      expect(endClause.end?.$gte).toEqual(new Date(from));
      expect(startClause.start?.$lte).toEqual(new Date(to));
    },
  );
});

describe('placeBookings', () => {
  const week = getPeriod('week', '2026-12-09');
  const booking = (id: string, start: string, end: string) => ({
    id,
    start: lisbon(start),
    end: lisbon(end),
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
    expect(
      cells(placeBookings([booking('b', start, end)], week, LISBON), 'b'),
    ).toEqual(expected);
  });

  it('places a stay across a month and year boundary', () => {
    const december = getPeriod('month', '2026-12-01');
    const january = getPeriod('month', '2027-01-01');
    const stay = booking('b', '2026-12-30', '2027-01-02');
    expect(cells(placeBookings([stay], december, LISBON), 'b')).toEqual([
      '2026-12-30>',
      '2026-12-31<>',
    ]);
    expect(cells(placeBookings([stay], january, LISBON), 'b')).toEqual([
      '2027-01-01<>',
      '2027-01-02<',
    ]);
  });

  it.each([
    [
      'a Lisbon',
      LISBON,
      '2026-12-10T16:00:00Z',
      '2026-12-12T11:00:00Z',
      ['2026-12-10', '2026-12-11', '2026-12-12'],
    ],
    [
      'a Los Angeles',
      LOS_ANGELES,
      '2026-12-11T00:00:00Z',
      '2026-12-13T19:00:00Z',
      ['2026-12-10', '2026-12-11', '2026-12-12', '2026-12-13'],
    ],
  ])(
    'places a stay on %s village calendar',
    (_, timeZone, start, end, days) => {
      expect(
        Object.keys(
          placeBookings([{ id: 'b', start, end }], week, timeZone),
        ).sort(),
      ).toEqual(days);
    },
  );

  it.each([
    [
      'European spring',
      LISBON,
      '2026-03-29',
      '2026-03-23T00:00:00Z',
      '2026-03-29T22:00:00Z',
    ],
    [
      'European autumn',
      LISBON,
      '2026-10-25',
      '2026-10-18T23:00:00Z',
      '2026-10-25T23:00:00Z',
    ],
    [
      'US spring',
      LOS_ANGELES,
      '2026-03-08',
      '2026-03-02T08:00:00Z',
      '2026-03-09T06:00:00Z',
    ],
    [
      'US autumn',
      LOS_ANGELES,
      '2026-11-01',
      '2026-10-26T07:00:00Z',
      '2026-11-02T07:00:00Z',
    ],
  ])(
    'covers every day of the %s clock-change week',
    (_, timeZone, sunday, start, end) => {
      const period = getPeriod('week', sunday);
      const stay = {
        id: 'b',
        start,
        end: new Date(new Date(end).getTime() - 3_600_000).toISOString(),
      };
      expect(
        Object.keys(placeBookings([stay], period, timeZone)).sort(),
      ).toEqual(periodDays(period));
    },
  );

  it('orders a day by start, then id, the same on every day of a stay', () => {
    const placed = placeBookings(
      [
        booking('late', '2026-12-09', '2026-12-11'),
        booking('b-early', '2026-12-01', '2026-12-11'),
        booking('a-early', '2026-12-01', '2026-12-10'),
      ],
      week,
      LISBON,
    );
    expect(placed['2026-12-09'].map((p) => p.booking.id)).toEqual([
      'a-early',
      'b-early',
      'late',
    ]);
    expect(placed['2026-12-10'].map((p) => p.booking.id)).toEqual([
      'a-early',
      'b-early',
      'late',
    ]);
    expect(placed['2026-12-11'].map((p) => p.booking.id)).toEqual([
      'b-early',
      'late',
    ]);
  });
});
