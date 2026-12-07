import { renderHook, waitFor } from '@testing-library/react';
import { TRPCClientError } from '@trpc/client';
import { fromJS } from 'immutable';

import {
  EventFilter,
  emailEventAttendees,
  eventEditModelBackend,
  fetchEvent,
  fetchEventReport,
  fetchEvents,
  fetchEventsByIds,
  fetchEventsByStartEndingAfter,
  fetchEventsEndingAfter,
  loadEvents,
  sendEventInvite,
  setEventAttendance,
  storeEvent,
  storeEventsByIds,
  updateEventPhoto,
  useEvents,
} from '../events';
import { trpc, trpcFor } from '../trpc';

const mockServerGet = jest.fn();
const mockServerReport = jest.fn();

jest.mock('../trpc', () => ({
  ...jest.requireActual('../trpc'),
  trpcFor: jest.fn(() => ({
    event: {
      get: { query: mockServerGet },
      report: { query: mockServerReport },
    },
  })),
  trpc: {
    event: {
      list: { query: jest.fn() },
      attendedBy: { query: jest.fn() },
      get: { query: jest.fn() },
      create: { mutate: jest.fn() },
      update: { mutate: jest.fn() },
      remove: { mutate: jest.fn() },
      attend: { mutate: jest.fn() },
      sendInvite: { mutate: jest.fn() },
      emailAttendees: { mutate: jest.fn() },
      report: { query: jest.fn() },
    },
  },
}));

const mockedTrpcFor = trpcFor as jest.Mock;
const event = trpc.event as unknown as {
  list: { query: jest.Mock };
  attendedBy: { query: jest.Mock };
  get: { query: jest.Mock };
  create: { mutate: jest.Mock };
  update: { mutate: jest.Mock };
  remove: { mutate: jest.Mock };
  attend: { mutate: jest.Mock };
  sendInvite: { mutate: jest.Mock };
  emailAttendees: { mutate: jest.Mock };
  report: { query: jest.Mock };
};

const NOW = new Date('2026-10-07T12:00:00.000Z');
const ISO = '2026-10-07T12:00:00.000Z';

const fest = { _id: 'e1', slug: 'fest', name: 'Fest', attendees: ['u1'] };
const camp = { _id: 'e2', slug: 'camp', name: 'Camp' };

const draft = {
  subject: 'Hello',
  body: 'See you soon',
  linkText: '',
  linkUrl: '',
};

const report = {
  event: { _id: 'e1', name: 'Fest', slug: 'fest', start: ISO, end: ISO },
  currency: 'EUR',
  mixedCurrencies: false,
  currencies: ['EUR'],
  totals: {
    ticketsSold: 2,
    attendees: 3,
    eventRevenue: 90,
    stayRevenue: 0,
    totalRevenue: 90,
  },
  attendance: { capacity: 0, confirmed: 3, held: 0, remaining: null },
  byOption: [{ name: 'general', count: 2, attendees: 3, revenue: 90 }],
  byPaymentMethod: [],
  bookings: {
    count: 0,
    attendees: 0,
    eventRevenue: 0,
    stayRevenue: 0,
    rentalRevenue: 0,
    utilityRevenue: 0,
    foodRevenue: 0,
    totalRevenue: 0,
    tokensStaked: 0,
    creditsPaid: 0,
    byStatus: {},
    notCounted: 0,
  },
  tickets: {
    count: 2,
    attendees: 3,
    revenue: 90,
    byStatus: { approved: 2 },
    byPaymentMethod: { card: 2 },
    linkedToBookings: 0,
    held: { count: 0, attendees: 0 },
    refunded: { count: 0, refundVal: 0 },
  },
};

const upcomingFilter: EventFilter = {
  where: { end: { $gt: NOW } },
  limit: 100,
  sort_by: 'start',
};
const pastFilter: EventFilter = {
  where: { end: { $lt: NOW } },
  limit: 20,
  sort_by: '-start',
};
const profileFilter: EventFilter = {
  where: {
    $or: [{ attendees: 'u1' }, { _id: { $in: ['e2'] } }],
    visibility: 'public',
    end: { $lt: NOW },
  },
  limit: 20,
  page: 1,
  sort_by: '-start',
};

const makePlatform = () => ({
  event: {
    find: jest.fn(),
    get: jest.fn().mockResolvedValue(undefined),
    getOne: jest.fn().mockResolvedValue(undefined),
    set: jest.fn(),
  },
});

const trpcError = (code: string, httpStatus: number, message: string) =>
  new TRPCClientError(message, {
    result: {
      error: {
        message,
        code: -32004,
        data: { code, httpStatus, zodError: null },
      },
    },
  });

beforeEach(() => {
  jest.clearAllMocks();
});

describe('on tRPC', () => {
  it('lists with the inputs each legacy read stood for', async () => {
    event.list.query.mockResolvedValue([fest, {}]);

    await expect(fetchEvents(500)).resolves.toEqual([fest, {}]);
    await fetchEventsByIds(['e1', 'e2'], 100);
    await fetchEventsEndingAfter(NOW, 100);
    await fetchEventsByStartEndingAfter(NOW, 100);

    expect(event.list.query.mock.calls).toEqual([
      [{ limit: 500 }],
      [{ ids: ['e1', 'e2'], limit: 100 }],
      [{ endAfter: ISO, limit: 100 }],
      [{ endAfter: ISO, limit: 100, sortBy: 'start' }],
    ]);
  });

  it('reads one on the browser client, or a server render token on its own', async () => {
    event.get.query.mockResolvedValue(fest);
    mockServerGet.mockResolvedValue(camp);

    await expect(fetchEvent('fest')).resolves.toBe(fest);
    await fetchEvent('fest', { token: undefined });
    await expect(fetchEvent('camp', { token: 'ssr-jwt' })).resolves.toBe(camp);

    expect(event.get.query.mock.calls).toEqual([
      [{ idOrSlug: 'fest' }],
      [{ idOrSlug: 'fest' }],
    ]);
    expect(mockedTrpcFor).toHaveBeenCalledWith('ssr-jwt');
    expect(mockServerGet).toHaveBeenCalledWith({ idOrSlug: 'camp' });
  });

  it("rejects a missing event with legacy's bare 404", async () => {
    event.get.query.mockRejectedValue(
      trpcError('NOT_FOUND', 404, 'Event not found'),
    );

    await expect(fetchEvent('gone')).rejects.toMatchObject({
      message: 'Request failed with status code 404',
      response: { status: 404, data: { results: null } },
    });
  });

  it('attends and patches the photo through mutations', async () => {
    event.attend.mutate.mockResolvedValue(fest);
    event.update.mutate.mockResolvedValue(fest);

    await expect(setEventAttendance('e1', true)).resolves.toBe(fest);
    await updateEventPhoto('e1', 'p1');

    expect(event.attend.mutate).toHaveBeenCalledWith({
      id: 'e1',
      attend: true,
    });
    expect(event.update.mutate).toHaveBeenCalledWith({
      idOrSlug: 'e1',
      data: { photo: 'p1' },
    });
  });

  it('rejects a failed RSVP with the API message', async () => {
    event.attend.mutate.mockRejectedValue(
      trpcError('UNAUTHORIZED', 401, 'Not signed in'),
    );

    await expect(setEventAttendance('e1', true)).rejects.toMatchObject({
      response: { status: 401, data: { error: 'Not signed in' } },
    });
  });

  it('sends the invite and the attendee email through mutations', async () => {
    event.sendInvite.mutate.mockResolvedValue({ sent: false });
    event.emailAttendees.mutate.mockResolvedValue({ sent: 12 });

    await expect(sendEventInvite('e1', 'u1')).resolves.toBe(undefined);
    await expect(emailEventAttendees('e1', draft)).resolves.toBe(12);

    expect(event.sendInvite.mutate).toHaveBeenCalledWith({
      id: 'e1',
      userId: 'u1',
    });
    expect(event.emailAttendees.mutate).toHaveBeenCalledWith({
      id: 'e1',
      ...draft,
    });
  });

  it("rejects an invite without a user with legacy's 400", async () => {
    await expect(sendEventInvite('e1', undefined)).rejects.toMatchObject({
      message: 'User ID is required',
      response: { status: 400, data: { error: 'User ID is required' } },
    });
    expect(event.sendInvite.mutate).not.toHaveBeenCalled();
  });

  it("rejects a non-staff attendee email with the API's message", async () => {
    const message = 'You are not allowed to email attendees of this event';
    event.emailAttendees.mutate.mockRejectedValue(
      trpcError('FORBIDDEN', 403, message),
    );

    await expect(emailEventAttendees('e1', draft)).rejects.toMatchObject({
      message,
      response: { status: 403, data: { error: message } },
    });
  });

  it('passes the report through unchanged, on the server render token when there is one', async () => {
    event.report.query.mockResolvedValue(report);
    mockServerReport.mockResolvedValue(report);

    await expect(fetchEventReport('e1', undefined)).resolves.toBe(report);
    await expect(fetchEventReport('e1', 'ssr-jwt')).resolves.toBe(report);

    expect(event.report.query.mock.calls).toEqual([[{ id: 'e1' }]]);
    expect(mockedTrpcFor).toHaveBeenCalledWith('ssr-jwt');
    expect(mockServerReport).toHaveBeenCalledWith({ id: 'e1' });
  });

  it('rejects a forbidden report with a status the page shows as not allowed', async () => {
    const message = 'You are not allowed to view this report';
    event.report.query.mockRejectedValue(trpcError('FORBIDDEN', 403, message));

    await expect(fetchEventReport('e1', undefined)).rejects.toMatchObject({
      response: { status: 403, data: { error: message } },
    });
  });

  it("maps the calendars' filters, the store's -created default included", async () => {
    const platform = makePlatform();
    event.list.query.mockResolvedValue([fest]);

    await expect(loadEvents(platform, upcomingFilter)).resolves.toEqual([fest]);
    await loadEvents(platform, pastFilter);
    await loadEvents(platform, { where: { end: { $gt: NOW } } });

    expect(event.list.query.mock.calls).toEqual([
      [{ endAfter: ISO, limit: 100, sortBy: 'start' }],
      [{ endBefore: ISO, limit: 20, sortBy: '-start' }],
      [{ endAfter: ISO, sortBy: '-created' }],
    ]);
    expect(platform.event.get).not.toHaveBeenCalled();
  });

  it('resolves undefined on a failed read, as the store does', async () => {
    event.list.query.mockRejectedValue(new Error('boom'));

    await expect(
      loadEvents(makePlatform(), pastFilter),
    ).resolves.toBeUndefined();
  });

  it("sends the profile's attended filter to attendedBy", async () => {
    event.attendedBy.query.mockResolvedValue([camp]);
    const platform = makePlatform();

    const { result } = renderHook(() => useEvents(platform, profileFilter));

    expect(result.current).toBeUndefined();
    await waitFor(() => expect(result.current?.count()).toBe(1));
    expect(result.current?.getIn([0, 'slug'])).toBe('camp');
    expect(event.attendedBy.query).toHaveBeenCalledWith({
      userId: 'u1',
      ids: ['e2'],
      endBefore: ISO,
      limit: 20,
      page: 1,
      sortBy: '-start',
    });
    expect(platform.event.get).not.toHaveBeenCalled();
    expect(platform.event.find).not.toHaveBeenCalled();
  });

  it('sends no ids before the attended ids land, and nothing without a member', async () => {
    event.attendedBy.query.mockResolvedValue([]);
    const platform = makePlatform();
    const noIds: EventFilter = {
      ...profileFilter,
      where: {
        $or: [{ attendees: 'u1' }],
        visibility: 'public',
        end: { $lt: NOW },
      },
    };
    const noMember: EventFilter = {
      ...profileFilter,
      where: { $or: [{}], visibility: 'public', end: { $lt: NOW } },
    };

    renderHook(() => useEvents(platform, noIds));
    const { result } = renderHook(() => useEvents(platform, noMember));

    await waitFor(() =>
      expect(event.attendedBy.query).toHaveBeenCalledTimes(1),
    );
    expect(event.attendedBy.query).toHaveBeenCalledWith({
      userId: 'u1',
      endBefore: ISO,
      limit: 20,
      page: 1,
      sortBy: '-start',
    });
    expect(result.current).toBeUndefined();
  });

  it("shows nothing for a new filter until its own read lands, as the store's find", async () => {
    event.list.query.mockResolvedValueOnce([fest]);
    event.list.query.mockRejectedValueOnce(new Error('boom'));
    const platform = makePlatform();

    const { result, rerender } = renderHook(
      ({ filter }) => useEvents(platform, filter),
      { initialProps: { filter: { ...pastFilter, page: 1 } } },
    );
    await waitFor(() => expect(result.current?.count()).toBe(1));
    rerender({ filter: { ...pastFilter, page: 2 } });
    await waitFor(() => expect(event.list.query).toHaveBeenCalledTimes(2));

    expect(event.list.query).toHaveBeenLastCalledWith({
      endBefore: ISO,
      limit: 20,
      page: 2,
      sortBy: '-start',
    });
    expect(result.current).toBeUndefined();
  });

  it('puts readable events in the store for findOne, skipping `{}` and failures', async () => {
    const platform = makePlatform();
    event.list.query.mockResolvedValueOnce([fest, {}]);
    event.get.query.mockResolvedValueOnce(camp);

    await storeEventsByIds(platform, ['e1', 'e3']);
    await storeEvent(platform, 'e2');

    expect(event.list.query).toHaveBeenCalledWith({
      ids: ['e1', 'e3'],
      sortBy: '-created',
    });
    expect(event.get.query).toHaveBeenCalledWith({ idOrSlug: 'e2' });
    expect(platform.event.set.mock.calls).toEqual([[fest], [camp]]);

    event.list.query.mockRejectedValueOnce(new Error('boom'));
    event.get.query.mockRejectedValueOnce(
      trpcError('NOT_FOUND', 404, 'Event not found'),
    );
    await expect(storeEventsByIds(platform, ['e1'])).resolves.toBeUndefined();
    await expect(storeEvent(platform, 'gone')).resolves.toBeUndefined();
    expect(platform.event.set).toHaveBeenCalledTimes(2);
    expect(platform.event.get).not.toHaveBeenCalled();
    expect(platform.event.getOne).not.toHaveBeenCalled();
  });

  describe('eventEditModelBackend', () => {
    it('loads by id or slug', async () => {
      event.get.query.mockResolvedValue(fest);

      await expect(eventEditModelBackend().load!('e1')).resolves.toBe(fest);
      expect(event.get.query).toHaveBeenCalledWith({ idOrSlug: 'e1' });
    });

    it('creates without an id and updates with one', async () => {
      event.create.mutate.mockResolvedValue(fest);
      event.update.mutate.mockResolvedValue(fest);
      const { save } = eventEditModelBackend();

      await save!({ name: 'Fest' });
      await save!({ name: 'Fest' }, 'e1');

      expect(event.create.mutate).toHaveBeenCalledWith({ name: 'Fest' });
      expect(event.update.mutate).toHaveBeenCalledWith({
        idOrSlug: 'e1',
        data: { name: 'Fest' },
      });
    });

    it('removes by id', async () => {
      event.remove.mutate.mockResolvedValue({ deleted: true });

      await expect(eventEditModelBackend().remove!('e1')).resolves.toBe(
        undefined,
      );
      expect(event.remove.mutate).toHaveBeenCalledWith({ id: 'e1' });
    });

    it('rejects with the error EditModel already knows how to show', async () => {
      event.update.mutate.mockRejectedValue(
        trpcError('NOT_FOUND', 404, 'Event not found'),
      );

      await expect(
        eventEditModelBackend().save!({}, 'gone'),
      ).rejects.toMatchObject({ message: 'Event not found' });
    });
  });
});
