import {
  CALENDAR_DEFAULT_STATUSES,
  CALENDAR_STATUS_OPTIONS,
  CalendarBar,
  CalendarMode,
  bookingsInPeriodFilter,
  buildCalendarMatrix,
  clipToPeriod,
  dailyOccupancy,
  dayEntries,
  dayListRows,
  getPeriod,
  gridDays,
  laneCells,
  listingGroups,
  listingUnits,
  occupancyLevel,
  packLanes,
  periodDays,
  shiftAnchor,
  stayNights,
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
    ['fortnight', '2026-12-09', '2026-12-07', '2026-12-20'],
    ['fortnight', '2026-12-07', '2026-12-07', '2026-12-20'],
    ['fortnight', '2026-12-13', '2026-12-07', '2026-12-20'],
    ['fortnight', '2026-05-01', '2026-04-27', '2026-05-10'],
    ['fortnight', '2027-01-01', '2026-12-28', '2027-01-10'],
    ['fortnight', '2026-03-29', '2026-03-23', '2026-04-05'],
    ['fortnight', '2026-10-25', '2026-10-19', '2026-11-01'],
    ['fortnight', '2026-03-08', '2026-03-02', '2026-03-15'],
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
    ['fortnight', '2026-12-30', 1, '2027-01-13'],
    ['fortnight', '2027-01-02', -1, '2026-12-19'],
    ['fortnight', '2026-03-25', 1, '2026-04-08'],
  ])('%s %s by %i is %s', (mode, anchor, step, expected) => {
    expect(shiftAnchor(mode, anchor, step)).toBe(expected);
  });
});

describe('periodDays', () => {
  it.each([
    ['2026-03-29', '2026-03-23', '2026-04-05'],
    ['2026-10-25', '2026-10-19', '2026-11-01'],
    ['2026-12-31', '2026-12-28', '2027-01-10'],
  ])('the fortnight of %s has 14 consecutive days', (anchor, first, last) => {
    const days = periodDays(getPeriod('fortnight', anchor));
    expect(days).toHaveLength(14);
    expect(days[0]).toBe(first);
    expect(days[13]).toBe(last);
    expect(new Set(days).size).toBe(14);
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

  it('leaves a fortnight unpadded', () => {
    expect(gridDays(getPeriod('fortnight', '2026-12-09'))).not.toContain(null);
  });
});

describe('bookingsInPeriodFilter', () => {
  it.each<[CalendarMode, string, string, string]>([
    ['month', '2026-12-09', '2026-12-01', '2026-12-31'],
    ['fortnight', '2026-12-31', '2026-12-28', '2027-01-10'],
    ['fortnight', '2026-03-29', '2026-03-23', '2026-04-05'],
    ['fortnight', '2026-10-25', '2026-10-19', '2026-11-01'],
  ])(
    'asks for %s of %s: bookings overlapping %s to %s in Lisbon',
    (mode, anchor, first, last) => {
      const { where, limit } = bookingsInPeriodFilter(
        getPeriod(mode, anchor),
        LISBON,
        CALENDAR_DEFAULT_STATUSES,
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
        CALENDAR_DEFAULT_STATUSES,
      );
      const [startClause, endClause] = where.$and ?? [];
      expect(endClause.end?.$gte).toEqual(new Date(from));
      expect(startClause.start?.$lte).toEqual(new Date(to));
    },
  );

  it('asks for the picked statuses', () => {
    const { where } = bookingsInPeriodFilter(
      getPeriod('fortnight', '2026-12-09'),
      LISBON,
      ['pending', 'cancelled'],
    );
    expect(where.status?.$in).toEqual(['pending', 'cancelled']);
  });
});

describe('calendar statuses', () => {
  it('offers every booking status once, the defaults among them', () => {
    expect(CALENDAR_STATUS_OPTIONS).toHaveLength(13);
    expect(new Set(CALENDAR_STATUS_OPTIONS).size).toBe(13);
    CALENDAR_DEFAULT_STATUSES.forEach((status) =>
      expect(CALENDAR_STATUS_OPTIONS).toContain(status),
    );
  });

  it.each(['en', 'pl', 'pt'])('have a %s label for every status', (locale) => {
    const messages = require(`../../locales/base-${locale}.json`);
    CALENDAR_STATUS_OPTIONS.forEach((status) =>
      expect(messages[`bookings_filter_status_${status}`]).toBeTruthy(),
    );
  });
});

describe('listingUnits', () => {
  it('numbers the rooms of a private listing', () => {
    expect(listingUnits({ private: true, quantity: 3, beds: 2 })).toEqual([
      { number: 1, room: 1 },
      { number: 2, room: 2 },
      { number: 3, room: 3 },
    ]);
  });

  it('gives a private listing without a quantity one room', () => {
    expect(
      listingUnits({ private: true, quantity: undefined as never, beds: 1 }),
    ).toEqual([{ number: 1, room: 1 }]);
  });

  it('numbers the beds of a shared listing room by room', () => {
    expect(listingUnits({ private: false, quantity: 2, beds: 3 })).toEqual([
      { number: 1, room: 1, bed: 1 },
      { number: 2, room: 1, bed: 2 },
      { number: 3, room: 1, bed: 3 },
      { number: 4, room: 2, bed: 1 },
      { number: 5, room: 2, bed: 2 },
      { number: 6, room: 2, bed: 3 },
    ]);
  });

  it('gives a shared listing without beds no rows', () => {
    expect(
      listingUnits({ private: false, quantity: 2, beds: undefined as never }),
    ).toEqual([]);
  });
});

describe('stayNights', () => {
  it('runs from the check-in day to the day before check-out', () => {
    expect(
      stayNights(
        { start: lisbon('2026-12-08'), end: lisbon('2026-12-10') },
        LISBON,
      ),
    ).toEqual({ start: '2026-12-08', end: '2026-12-09' });
  });

  it('keeps the one day of a stay that ends the day it starts', () => {
    expect(
      stayNights(
        {
          start: lisbon('2026-12-08', '10:00'),
          end: lisbon('2026-12-08', '14:00'),
        },
        LISBON,
      ),
    ).toEqual({ start: '2026-12-08', end: '2026-12-08' });
  });

  it('counts village days across the spring clock change', () => {
    expect(
      stayNights(
        { start: '2026-03-28T23:30:00Z', end: '2026-03-29T23:30:00Z' },
        LISBON,
      ),
    ).toEqual({ start: '2026-03-28', end: '2026-03-29' });
  });
});

describe('clipToPeriod', () => {
  const fortnight = getPeriod('fortnight', '2026-12-09');
  const stay = (start: string, end: string) => ({
    start: lisbon(start),
    end: lisbon(end),
  });

  it('spans the nights of a stay inside the period', () => {
    expect(
      clipToPeriod(stay('2026-12-08', '2026-12-11'), fortnight, LISBON),
    ).toMatchObject({
      offset: 1,
      span: 3,
      continuesBefore: false,
      continuesAfter: false,
    });
  });

  it('clips a stay at both ends of the period', () => {
    expect(
      clipToPeriod(stay('2026-12-01', '2027-01-05'), fortnight, LISBON),
    ).toMatchObject({
      offset: 0,
      span: 14,
      continuesBefore: true,
      continuesAfter: true,
    });
  });

  it('clips across a year boundary', () => {
    expect(
      clipToPeriod(
        stay('2026-12-30', '2027-01-03'),
        getPeriod('month', '2026-12-01'),
        LISBON,
      ),
    ).toMatchObject({
      offset: 29,
      span: 2,
      continuesBefore: false,
      continuesAfter: true,
    });
  });

  it('leaves out a stay checking out on the first day', () => {
    expect(
      clipToPeriod(stay('2026-12-03', '2026-12-07'), fortnight, LISBON),
    ).toBeNull();
  });

  it('leaves out a stay after the period', () => {
    expect(
      clipToPeriod(stay('2026-12-21', '2026-12-23'), fortnight, LISBON),
    ).toBeNull();
  });
});

const bar = (id: string, offset: number, span: number) =>
  ({
    booking: { id },
    offset,
    span,
    continuesBefore: false,
    continuesAfter: false,
  }) as CalendarBar<{ id: string }>;

describe('packLanes', () => {
  it('stacks overlapping bars and reuses a lane once it frees up', () => {
    const lanes = packLanes([
      bar('c', 3, 2),
      bar('a', 0, 3),
      bar('b', 1, 2),
      bar('d', 3, 1),
    ]);
    expect(lanes.map((lane) => lane.map((b) => b.booking.id))).toEqual([
      ['a', 'c'],
      ['b', 'd'],
    ]);
  });
});

describe('laneCells', () => {
  it('fills the days around bars with free cells', () => {
    const lane = [bar('a', 1, 2), bar('b', 5, 1)];
    expect(laneCells(lane, 7)).toEqual([
      { day: 0 },
      { bar: lane[0] },
      { day: 3 },
      { day: 4 },
      { bar: lane[1] },
      { day: 6 },
    ]);
  });

  it('gives an empty lane one free cell a day', () => {
    expect(laneCells([], 3)).toEqual([{ day: 0 }, { day: 1 }, { day: 2 }]);
  });
});

describe('buildCalendarMatrix', () => {
  const fortnight = getPeriod('fortnight', '2026-12-09');
  const rooms = {
    _id: 'rooms',
    name: 'Garden',
    private: true,
    quantity: 3,
    beds: 2,
  };
  const dorm = {
    _id: 'dorm',
    name: 'Dorm',
    private: false,
    quantity: 2,
    beds: 3,
  };
  const stay = (
    id: string,
    listing: string,
    roomOrBedNumbers: (number | null)[] | null | undefined,
    start = '2026-12-08',
    end = '2026-12-10',
  ) => ({
    id,
    listing,
    roomOrBedNumbers,
    start: lisbon(start),
    end: lisbon(end),
  });
  const build = (bookings: ReturnType<typeof stay>[]) =>
    buildCalendarMatrix([rooms, dorm], bookings, fortnight, LISBON);
  const idsByRow = (matrix: ReturnType<typeof build>) =>
    matrix.groups.map(({ rows }) =>
      rows.map(({ lanes }) => lanes.map((l) => l.map((b) => b.booking.id))),
    );

  it('puts a stay in the row of each room or bed it holds', () => {
    const matrix = build([
      stay('one', 'rooms', [2]),
      stay('two', 'rooms', [1, 3]),
      stay('bed', 'dorm', [5]),
    ]);
    expect(idsByRow(matrix)).toEqual([
      [[['two']], [['one']], [['two']]],
      [[], [], [], [], [['bed']], []],
    ]);
    expect(matrix.unassigned).toEqual([]);
  });

  it.each([
    ['no numbers', undefined],
    ['null numbers', null],
    ['an empty list', []],
    ['a number past the last room', [4]],
    ['zero', [0]],
    ['a fraction', [1.5]],
    ['a null entry', [null]],
  ])('leaves a stay with %s unassigned, in no row', (_, numbers) => {
    const matrix = build([stay('x', 'rooms', numbers)]);
    expect(matrix.unassigned.map((b) => b.booking.id)).toEqual(['x']);
    expect(idsByRow(matrix).flat(3)).toEqual([]);
  });

  it('places the numbers that match and ignores the rest', () => {
    const matrix = build([stay('x', 'rooms', [2, 9])]);
    expect(idsByRow(matrix)[0]).toEqual([[], [['x']], []]);
    expect(matrix.unassigned).toEqual([]);
  });

  it('leaves a stay of an unknown listing unassigned', () => {
    const matrix = build([stay('x', 'elsewhere', [1])]);
    expect(idsByRow(matrix).flat(3)).toEqual([]);
    expect(matrix.unassigned.map((b) => b.booking.id)).toEqual(['x']);
  });

  it('shows only the picked listing and its stays', () => {
    const matrix = buildCalendarMatrix(
      [rooms, dorm],
      [
        stay('room', 'rooms', [1]),
        stay('bed', 'dorm', []),
        stay('away', 'elsewhere', [1]),
      ],
      fortnight,
      LISBON,
      'rooms',
    );
    expect(matrix.groups.map((g) => g.listing._id)).toEqual(['rooms']);
    expect(idsByRow(matrix)).toEqual([[[['room']], [], []]]);
    expect(matrix.unassigned).toEqual([]);
  });

  it('keeps back-to-back stays in one lane and overlapping ones in two', () => {
    const matrix = build([
      stay('first', 'rooms', [1], '2026-12-08', '2026-12-10'),
      stay('next', 'rooms', [1], '2026-12-10', '2026-12-12'),
      stay('clash', 'rooms', [2], '2026-12-08', '2026-12-10'),
      stay('double', 'rooms', [2], '2026-12-09', '2026-12-11'),
    ]);
    expect(idsByRow(matrix)[0]).toEqual([
      [['first', 'next']],
      [['clash'], ['double']],
      [],
    ]);
  });

  it('orders unassigned stays by first day, then id', () => {
    const matrix = build([
      stay('b', 'rooms', [], '2026-12-09', '2026-12-10'),
      stay('c', 'dorm', [], '2026-12-08', '2026-12-09'),
      stay('a', 'rooms', [], '2026-12-09', '2026-12-11'),
    ]);
    expect(matrix.unassigned.map((b) => b.booking.id)).toEqual(['c', 'a', 'b']);
  });
});

describe('dailyOccupancy', () => {
  const fortnight = getPeriod('fortnight', '2026-12-09');
  const rooms = {
    _id: 'rooms',
    name: 'Garden',
    private: true,
    quantity: 2,
    beds: 1,
  };
  const dorm = {
    _id: 'dorm',
    name: 'Dorm',
    private: false,
    quantity: 1,
    beds: 4,
  };
  const studio = {
    _id: 'studio',
    name: 'Studio',
    private: true,
    quantity: 2,
    beds: 1,
    priceDuration: 'hour',
  };
  const stay = (
    id: string,
    numbers: number[],
    start: string,
    end: string,
    listing = 'rooms',
    adults?: number,
  ) => ({
    id,
    listing,
    roomOrBedNumbers: numbers,
    adults,
    start: lisbon(start),
    end: lisbon(end),
  });
  const occupancy = (bookings: ReturnType<typeof stay>[], listingId?: string) =>
    dailyOccupancy(
      buildCalendarMatrix(
        [rooms, dorm, studio],
        bookings,
        fortnight,
        LISBON,
        listingId,
      ),
      4,
    );

  it('counts rows with a stay each day', () => {
    expect(
      occupancy([
        stay('a', [1], '2026-12-07', '2026-12-09'),
        stay('b', [2], '2026-12-08', '2026-12-09'),
        stay('c', [2], '2026-12-08', '2026-12-10'),
      ]),
    ).toEqual([
      { booked: 1, total: 6 },
      { booked: 2, total: 6 },
      { booked: 1, total: 6 },
      { booked: 0, total: 6 },
    ]);
  });

  it('counts the places unassigned stays take', () => {
    expect(
      occupancy([
        stay('room', [], '2026-12-07', '2026-12-08'),
        stay('rooms', [5, 6], '2026-12-08', '2026-12-09'),
        stay('party', [], '2026-12-09', '2026-12-10', 'dorm', 3),
        stay('alone', [], '2026-12-10', '2026-12-11', 'dorm'),
      ]),
    ).toEqual([
      { booked: 1, total: 6 },
      { booked: 2, total: 6 },
      { booked: 3, total: 6 },
      { booked: 1, total: 6 },
    ]);
  });

  it('caps each listing at its rooms or beds', () => {
    expect(
      occupancy([
        stay('a', [1], '2026-12-07', '2026-12-08'),
        stay('u', [], '2026-12-07', '2026-12-08'),
        stay('v', [], '2026-12-07', '2026-12-08'),
        stay('party', [], '2026-12-07', '2026-12-08', 'dorm', 9),
      ])[0],
    ).toEqual({ booked: 6, total: 6 });
  });

  it('counts only the picked listing', () => {
    expect(
      occupancy(
        [
          stay('a', [1], '2026-12-07', '2026-12-08'),
          stay('party', [], '2026-12-07', '2026-12-08', 'dorm', 3),
        ],
        'dorm',
      )[0],
    ).toEqual({ booked: 3, total: 4 });
  });

  it('leaves out hourly listings and stays of unknown listings', () => {
    expect(
      occupancy([
        stay('hour', [1], '2026-12-07', '2026-12-08', 'studio'),
        stay('lost', [], '2026-12-07', '2026-12-08', 'elsewhere'),
      ])[0],
    ).toEqual({ booked: 0, total: 6 });
  });
});

describe('occupancyLevel', () => {
  it.each([
    [0, 0, 'low'],
    [0, 4, 'low'],
    [1, 4, 'low'],
    [2, 4, 'high'],
    [3, 4, 'high'],
    [4, 4, 'full'],
    [5, 4, 'full'],
  ])('%i of %i booked is %s', (booked, total, level) => {
    expect(occupancyLevel({ booked, total })).toBe(level);
  });
});

describe('dayEntries', () => {
  it('lists the stays of a day room by room', () => {
    const listing = {
      _id: 'rooms',
      name: 'Garden',
      private: true,
      quantity: 2,
      beds: 1,
    };
    const matrix = buildCalendarMatrix(
      [listing],
      [
        {
          id: 'late',
          listing: 'rooms',
          roomOrBedNumbers: [2],
          start: lisbon('2026-12-08'),
          end: lisbon('2026-12-10'),
        },
        {
          id: 'early',
          listing: 'rooms',
          roomOrBedNumbers: [1],
          start: lisbon('2026-12-09'),
          end: lisbon('2026-12-10'),
        },
      ],
      getPeriod('fortnight', '2026-12-09'),
      LISBON,
    );
    expect(
      dayEntries(matrix, 2).map((e) => [e.unit.number, e.booking.id]),
    ).toEqual([
      [1, 'early'],
      [2, 'late'],
    ]);
    expect(dayEntries(matrix, 3)).toEqual([]);
  });
});

describe('listingGroups', () => {
  const fortnight = getPeriod('fortnight', '2026-12-09');
  const rooms = {
    _id: 'rooms',
    name: 'Garden',
    private: true,
    quantity: 3,
    beds: 1,
  };
  const dorm = {
    _id: 'dorm',
    name: 'Dorm',
    private: false,
    quantity: 2,
    beds: 2,
  };
  const stay = (id: string, listing: string, numbers: number[]) => ({
    id,
    listing,
    roomOrBedNumbers: numbers,
    start: lisbon('2026-12-08'),
    end: lisbon('2026-12-10'),
  });
  const matrix = buildCalendarMatrix(
    [rooms, dorm],
    [
      stay('a', 'rooms', [1]),
      stay('b', 'rooms', [1]),
      stay('c', 'rooms', [3]),
      stay('u', 'dorm', []),
    ],
    fortnight,
    LISBON,
  );
  const summary = (groups: ReturnType<typeof listingGroups>) =>
    groups.map(({ listing, booked, total, isOpen }) => [
      listing._id,
      booked,
      total,
      isOpen,
    ]);

  it('counts the rooms or beds with a stay, opening only listings that have one', () => {
    expect(summary(listingGroups(matrix, {}, false))).toEqual([
      ['rooms', 2, 3, true],
      ['dorm', 0, 4, false],
    ]);
  });

  it('keeps a toggled listing as toggled', () => {
    expect(
      summary(listingGroups(matrix, { rooms: false, dorm: true }, false)),
    ).toEqual([
      ['rooms', 2, 3, false],
      ['dorm', 0, 4, true],
    ]);
  });

  it('hides listings with no stay in a row when asked', () => {
    expect(summary(listingGroups(matrix, { dorm: true }, true))).toEqual([
      ['rooms', 2, 3, true],
    ]);
  });
});

describe('dayListRows', () => {
  const period = { start: '2026-12-07', end: '2026-12-13' };
  const days = periodDays(period);
  const rooms = {
    _id: 'rooms',
    name: 'Garden',
    private: true,
    quantity: 2,
    beds: 1,
  };
  const build = (
    bookings: Parameters<typeof buildCalendarMatrix>[1],
    shown: string[] = [],
  ) => {
    const matrix = buildCalendarMatrix([rooms], bookings, period, LISBON);
    return dayListRows(
      matrix,
      dailyOccupancy(matrix, days.length),
      days,
      shown,
    ).map((row) =>
      'from' in row
        ? [days[row.from], days[row.to]]
        : [days[row.day], row.entries.map((e) => e.booking.id)],
    );
  };
  const stay = (
    id: string,
    start: string,
    end: string,
    numbers: number[] = [1],
  ) => ({
    id,
    listing: 'rooms',
    roomOrBedNumbers: numbers,
    start: lisbon(start),
    end: lisbon(end),
  });

  it('folds each run of days with no stay into one row', () => {
    expect(build([stay('a', '2026-12-09', '2026-12-11')])).toEqual([
      ['2026-12-07', '2026-12-08'],
      ['2026-12-09', ['a']],
      ['2026-12-10', ['a']],
      ['2026-12-11', '2026-12-13'],
    ]);
  });

  it('folds the whole period when it has no stay', () => {
    expect(build([])).toEqual([['2026-12-07', '2026-12-13']]);
  });

  it('keeps a day with only an unassigned stay unfolded', () => {
    expect(build([stay('u', '2026-12-08', '2026-12-09', [])])).toEqual([
      ['2026-12-07', '2026-12-07'],
      ['2026-12-08', []],
      ['2026-12-09', '2026-12-13'],
    ]);
  });

  it('shows the asked days in full, splitting their run', () => {
    expect(build([], ['2026-12-09', '2026-12-10'])).toEqual([
      ['2026-12-07', '2026-12-08'],
      ['2026-12-09', []],
      ['2026-12-10', []],
      ['2026-12-11', '2026-12-13'],
    ]);
  });
});
