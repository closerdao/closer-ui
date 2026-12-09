import {
  DEFAULT_HOST_LIST_FILTERS,
  HostListFilters,
  clearedFilters,
  dateRangeBounds,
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
        'checked-in',
        'checked-out',
        'pending-refund',
      ],
      limit: 36,
      sortBy: '-created',
      page: 2,
    });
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
      type: 'volunteer',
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
    const input = hostListInput(withFilters({ type: 'stay' }), {
      ...options,
      search: 'eric',
    });
    expect(input).toMatchObject({ search: 'eric', type: 'stay' });
  });

  it('sends the type and the chosen event', () => {
    const input = hostListInput(
      withFilters({ type: 'event', event: { id: 'e1', name: 'Gathering' } }),
      options,
    );
    expect(input).toMatchObject({ type: 'event', eventId: 'e1' });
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

describe('dateRangeBounds', () => {
  const range = { from: '2026-09-22', to: '2026-09-24' };

  it('staying: arrived by the end of the last day, leaving after the first', () => {
    expect(dateRangeBounds('staying', range, TZ)).toEqual({
      startBefore: '2026-09-24T22:59:59.999Z',
      endAfter: '2026-09-22T23:00:00.000Z',
    });
  });

  it('keeps day boundaries at local midnight when the clocks change', () => {
    const spring = { from: '2026-03-29', to: '2026-03-29' };
    expect(dateRangeBounds('staying', spring, TZ)).toEqual({
      startBefore: '2026-03-29T22:59:59.999Z',
      endAfter: '2026-03-29T23:00:00.000Z',
    });
    const autumn = { from: '2026-10-25', to: '2026-10-25' };
    expect(dateRangeBounds('arriving', autumn, TZ)).toEqual({
      startAfter: '2026-10-24T23:00:00.000Z',
      startBefore: '2026-10-25T23:59:59.999Z',
    });
  });

  it('staying on a single day leaves out who checks out that day', () => {
    const bounds = dateRangeBounds(
      'staying',
      { from: '2026-09-22', to: '2026-09-22' },
      TZ,
    );
    const isStaying = (start: string, end: string) =>
      new Date(start) <= new Date(bounds.startBefore!) &&
      new Date(end) >= new Date(bounds.endAfter!);

    expect(isStaying('2026-09-20T15:00:00Z', '2026-09-22T10:00:00Z')).toBe(
      false,
    );
    expect(isStaying('2026-09-20T15:00:00Z', '2026-09-23T10:00:00Z')).toBe(
      true,
    );
    expect(isStaying('2026-09-22T15:00:00Z', '2026-09-23T10:00:00Z')).toBe(
      true,
    );
    expect(isStaying('2026-09-23T15:00:00Z', '2026-09-25T10:00:00Z')).toBe(
      false,
    );
  });

  it('arriving: start anywhere from the first day to the end of the last', () => {
    expect(dateRangeBounds('arriving', range, TZ)).toEqual({
      startAfter: '2026-09-21T23:00:00.000Z',
      startBefore: '2026-09-24T22:59:59.999Z',
    });
  });

  it('departing: end anywhere from the first day to the end of the last', () => {
    expect(dateRangeBounds('departing', range, TZ)).toEqual({
      endAfter: '2026-09-21T23:00:00.000Z',
      endBefore: '2026-09-24T22:59:59.999Z',
    });
  });

  it('includes an arrival late on the last day', () => {
    const { startBefore } = dateRangeBounds('arriving', range, TZ);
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

  it('is false once cleared, whatever the sort', () => {
    const cleared = clearedFilters(
      withFilters({
        type: 'stay',
        dateRange: { from: '2026-09-22', to: '2026-09-22' },
        sort: { key: 'start', direction: 'desc' },
      }),
    );
    expect(hasNarrowingFilters(cleared)).toBe(false);
    expect(cleared.sort).toEqual({ key: 'start', direction: 'desc' });
  });
});
