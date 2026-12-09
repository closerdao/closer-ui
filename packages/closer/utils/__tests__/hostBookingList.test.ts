import {
  DEFAULT_HOST_LIST_FILTERS,
  HostListFilters,
  clearedFilters,
  dateRangeInput,
  exactBookingId,
  formatDayRange,
  hasNarrowingFilters,
  hostListInput,
  nextDayRange,
  sortForMode,
} from '../hostBookingList';

const TZ = 'Europe/Lisbon';
const ID = '6a1f00c2b3d4e5f60718293a';
const options = { page: 2, limit: 36, today: '2026-09-22', timeZone: TZ };
const withFilters = (patch: Partial<HostListFilters>): HostListFilters => ({
  ...DEFAULT_HOST_LIST_FILTERS,
  ...patch,
});

describe('exactBookingId', () => {
  it('reads a whole 24-character id, trimmed and lower-cased', () => {
    expect(exactBookingId(` ${ID.toUpperCase()} `)).toBe(ID);
  });

  it.each(['6a', '6a1f00c2', ID.slice(0, 23), `${ID}0`, 'eric', '', undefined])(
    'leaves %p to the text search',
    (term) => {
      expect(exactBookingId(term)).toBeNull();
    },
  );
});

describe('hostListInput', () => {
  it('sends the default statuses, newest first', () => {
    expect(hostListInput(DEFAULT_HOST_LIST_FILTERS, options)).toEqual({
      statuses: [
        'pending',
        'pending-payment',
        'confirmed',
        'paid',
        'tokens-staked',
        'credits-paid',
        'pending-refund',
        'checked-in',
        'checked-out',
      ],
      limit: 36,
      sortBy: '-created',
      page: 2,
    });
  });

  it('keeps legacy checked-in and checked-out bookings with paid', () => {
    expect(
      hostListInput(withFilters({ statuses: ['pending'] }), options).statuses,
    ).toEqual(['pending']);
    expect(
      hostListInput(withFilters({ statuses: ['paid'] }), options).statuses,
    ).toEqual(['paid', 'checked-in', 'checked-out']);
    expect(
      hostListInput(withFilters({ statuses: ['tokens-staked'] }), options)
        .statuses,
    ).toEqual(['tokens-staked', 'checked-in', 'checked-out']);
    expect(
      hostListInput(withFilters({ statuses: ['credits-paid'] }), options)
        .statuses,
    ).toEqual(['credits-paid', 'checked-in', 'checked-out']);
  });

  it('sends no status clause once every status is picked', () => {
    const input = hostListInput(
      clearedFilters(DEFAULT_HOST_LIST_FILTERS),
      options,
    );
    expect(input).not.toHaveProperty('statuses');
    expect(input).not.toHaveProperty('excludeStatuses');
  });

  it('looks up an exact booking id with every filter dropped', () => {
    const narrowed = withFilters({
      statuses: ['pending'],
      types: ['volunteer', 'event'],
      presence: 'checked-in',
      event: { id: 'e1', name: 'Gathering' },
      dateRange: { from: '2026-09-22', to: '2026-09-24' },
      sort: { key: 'upcoming', direction: 'asc' },
    });
    expect(hostListInput(narrowed, { ...options, search: ID })).toEqual({
      search: ID,
      limit: 36,
      page: 2,
    });
  });

  it('passes a text search through beside the filters', () => {
    const input = hostListInput(withFilters({ types: ['stay'] }), {
      ...options,
      search: 'eric',
    });
    expect(input).toMatchObject({ search: 'eric', types: ['stay'] });
  });

  it('sends several types and the chosen event, never the single type', () => {
    const input = hostListInput(
      withFilters({
        types: ['event', 'stay'],
        event: { id: 'e1', name: 'Gathering' },
      }),
      options,
    );
    expect(input).toMatchObject({ types: ['event', 'stay'], eventId: 'e1' });
    expect(input).not.toHaveProperty('type');
  });

  it('sends no type clause when no type is picked', () => {
    expect(
      hostListInput(DEFAULT_HOST_LIST_FILTERS, options),
    ).not.toHaveProperty('types');
  });

  it.each(['not-checked-in', 'checked-in', 'checked-out'] as const)(
    'sends the %s presence',
    (presence) => {
      expect(hostListInput(withFilters({ presence }), options).presence).toBe(
        presence,
      );
    },
  );

  it('sends no presence by default', () => {
    expect(
      hostListInput(DEFAULT_HOST_LIST_FILTERS, options),
    ).not.toHaveProperty('presence');
  });

  it('sends staying days as calendar days, without start or end bounds', () => {
    const input = hostListInput(
      withFilters({
        dateMode: 'staying',
        dateRange: { from: '2026-09-22', to: '2026-09-22' },
      }),
      options,
    );
    expect(input.staying).toEqual({ from: '2026-09-22', to: '2026-09-22' });
    expect(input).not.toHaveProperty('startBefore');
    expect(input).not.toHaveProperty('endAfter');
  });

  it('sends no date clause once the filters are cleared', () => {
    const input = hostListInput(
      clearedFilters(
        withFilters({
          types: ['stay'],
          presence: 'checked-out',
          dateRange: { from: '2026-09-22', to: '2026-09-24' },
        }),
      ),
      options,
    );
    expect(input).toEqual({ limit: 36, sortBy: '-created', page: 2 });
  });

  describe('sort', () => {
    it.each([
      ['created', 'desc', '-created'],
      ['created', 'asc', 'created'],
      ['start', 'asc', 'start'],
      ['start', 'desc', '-start'],
      ['end', 'asc', 'end'],
      ['end', 'desc', '-end'],
    ] as const)('%s %s sorts by %s', (key, direction, sortBy) => {
      expect(
        hostListInput(withFilters({ sort: { key, direction } }), options)
          .sortBy,
      ).toBe(sortBy);
    });

    it('lists upcoming stays by arrival from the start of today', () => {
      const input = hostListInput(
        withFilters({ sort: { key: 'upcoming', direction: 'desc' } }),
        options,
      );
      expect(input.sortBy).toBe('start');
      expect(input.endAfter).toBe('2026-09-21T23:00:00.000Z');
    });

    it('lists upcoming stays inside the staying days', () => {
      const input = hostListInput(
        withFilters({
          sort: { key: 'upcoming', direction: 'asc' },
          dateRange: { from: '2026-10-01', to: '2026-10-05' },
        }),
        options,
      );
      expect(input.staying).toEqual({ from: '2026-10-01', to: '2026-10-05' });
      expect(input.endAfter).toBe('2026-09-21T23:00:00.000Z');
    });

    it('keeps the later of the upcoming and date range lower bounds', () => {
      const input = hostListInput(
        withFilters({
          sort: { key: 'upcoming', direction: 'asc' },
          dateMode: 'departing',
          dateRange: { from: '2026-10-01', to: '2026-10-05' },
        }),
        options,
      );
      expect(input.endAfter).toBe('2026-09-30T23:00:00.000Z');
      expect(input.endBefore).toBe('2026-10-05T22:59:59.999Z');
    });

    it.each([
      ['staying', 'start'],
      ['arriving', 'start'],
      ['departing', 'end'],
    ] as const)('%s defaults to %s ascending', (mode, key) => {
      expect(sortForMode(mode)).toEqual({ key, direction: 'asc' });
    });
  });
});

describe('dateRangeInput', () => {
  const range = { from: '2026-09-22', to: '2026-09-24' };

  it('staying: the calendar days, left to the API', () => {
    expect(dateRangeInput('staying', range, TZ)).toEqual({ staying: range });
  });

  it('staying on a single day sends that day as both ends', () => {
    const day = { from: '2026-09-22', to: '2026-09-22' };
    expect(dateRangeInput('staying', day, TZ)).toEqual({ staying: day });
  });

  it('keeps day boundaries at local midnight when the clocks change', () => {
    const spring = { from: '2026-03-29', to: '2026-03-29' };
    expect(dateRangeInput('departing', spring, TZ)).toEqual({
      endAfter: '2026-03-29T00:00:00.000Z',
      endBefore: '2026-03-29T22:59:59.999Z',
    });
    const autumn = { from: '2026-10-25', to: '2026-10-25' };
    expect(dateRangeInput('arriving', autumn, TZ)).toEqual({
      startAfter: '2026-10-24T23:00:00.000Z',
      startBefore: '2026-10-25T23:59:59.999Z',
    });
  });

  it('arriving: start anywhere from the first day to the end of the last', () => {
    expect(dateRangeInput('arriving', range, TZ)).toEqual({
      startAfter: '2026-09-21T23:00:00.000Z',
      startBefore: '2026-09-24T22:59:59.999Z',
    });
  });

  it('departing: end anywhere from the first day to the end of the last', () => {
    expect(dateRangeInput('departing', range, TZ)).toEqual({
      endAfter: '2026-09-21T23:00:00.000Z',
      endBefore: '2026-09-24T22:59:59.999Z',
    });
  });

  it('includes an arrival late on the last day', () => {
    const { startBefore } = dateRangeInput('arriving', range, TZ);
    expect(new Date('2026-09-24T20:00:00Z') <= new Date(startBefore!)).toBe(
      true,
    );
  });
});

describe('nextDayRange', () => {
  it('starts with a single day', () => {
    expect(nextDayRange(null, '2026-09-22')).toEqual({
      from: '2026-09-22',
      to: '2026-09-22',
    });
  });

  it('keeps a single day when the same day is clicked again', () => {
    const single = { from: '2026-09-22', to: '2026-09-22' };
    expect(nextDayRange(single, '2026-09-22')).toEqual(single);
  });

  it('extends a single day either way', () => {
    const single = { from: '2026-09-22', to: '2026-09-22' };
    expect(nextDayRange(single, '2026-09-24')).toEqual({
      from: '2026-09-22',
      to: '2026-09-24',
    });
    expect(nextDayRange(single, '2026-09-20')).toEqual({
      from: '2026-09-20',
      to: '2026-09-22',
    });
  });

  it('starts over after a full range', () => {
    expect(
      nextDayRange({ from: '2026-09-22', to: '2026-09-24' }, '2026-09-23'),
    ).toEqual({ from: '2026-09-23', to: '2026-09-23' });
  });
});

describe('formatDayRange', () => {
  it.each([
    [{ from: '2026-09-22', to: '2026-09-22' }, '22 Sep'],
    [{ from: '2026-09-22', to: '2026-09-24' }, '22–24 Sep'],
    [{ from: '2026-09-30', to: '2026-10-02' }, '30 Sep – 2 Oct'],
  ])('%p reads %s', (range, label) => {
    expect(formatDayRange(range)).toBe(label);
  });
});

describe('hasNarrowingFilters', () => {
  it('counts the default statuses as narrowing', () => {
    expect(hasNarrowingFilters(DEFAULT_HOST_LIST_FILTERS)).toBe(true);
  });

  it('counts a picked type or presence as narrowing', () => {
    const cleared = clearedFilters(DEFAULT_HOST_LIST_FILTERS);
    expect(hasNarrowingFilters({ ...cleared, types: ['residency'] })).toBe(
      true,
    );
    expect(
      hasNarrowingFilters({ ...cleared, presence: 'not-checked-in' }),
    ).toBe(true);
  });

  it('is false once cleared, whatever the sort', () => {
    const cleared = clearedFilters(
      withFilters({
        types: ['stay'],
        presence: 'checked-in',
        dateRange: { from: '2026-09-22', to: '2026-09-22' },
        sort: { key: 'start', direction: 'desc' },
      }),
    );
    expect(hasNarrowingFilters(cleared)).toBe(false);
    expect(cleared.sort).toEqual({ key: 'start', direction: 'desc' });
  });
});
