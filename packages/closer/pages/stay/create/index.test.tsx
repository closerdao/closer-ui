import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { renderWithNextIntl } from '../../../test/utils';
import type { Stay } from '../../../types/stay';
import { buildStayCreateHrefFromStay } from '../../../utils/stayRouting.helpers';
import {
  checkStayListingAvailability,
  createStay,
  searchStays,
} from '../../../utils/stays.api';
import StayCreatePage from './index';

let mockSearchBarProps: Record<string, unknown> = {};
jest.mock('../../../components/StaySearchBar', () => ({
  __esModule: true,
  default: (props: Record<string, unknown>) => {
    mockSearchBarProps = props;
    return <div data-testid="search-bar" />;
  },
}));

jest.mock('../../../utils/stays.api', () => ({
  searchStays: jest.fn(),
  createStay: jest.fn(),
  checkStayListingAvailability: jest.fn(),
}));

jest.mock('../../../components/DateTimePicker', () => ({
  __esModule: true,
  default: ({ setStartDate, setEndDate }: any) => (
    <>
      <button
        type="button"
        onClick={() => {
          setStartDate('2026-07-03');
          setEndDate('2026-07-03');
        }}
      >
        pick day
      </button>
      <button
        type="button"
        onClick={() => {
          setStartDate('2026-07-03 10:00');
          setEndDate('2026-07-03 12:00');
        }}
      >
        pick hours
      </button>
    </>
  ),
}));

const LISTING_ID = 'listing-1';
const USER_ID = 'user-1';

let mockQuery: Record<string, string> = {};
const routerReplace = jest.fn();
const routerPush = jest.fn();

jest.mock('next/router', () => ({
  useRouter: () => ({
    query: mockQuery,
    pathname: '/stay/create',
    asPath: '/stay/create',
    isReady: true,
    replace: routerReplace,
    push: routerPush,
    prefetch: jest.fn(),
    events: { on: jest.fn(), off: jest.fn(), emit: jest.fn() },
  }),
}));

let mockUser: any = null;
let mockIsAuthLoading = false;

jest.mock('../../../contexts/auth', () => ({
  useAuth: () => ({
    isAuthenticated: !!mockUser,
    user: mockUser,
    isLoading: mockIsAuthLoading,
  }),
}));

const blockingEvent = {
  _id: 'event-1',
  name: 'Regeneration Week',
  slug: 'regeneration-week',
  start: '2026-06-01',
  end: '2026-06-10',
  blocksBookingCalendar: true,
};

const listing = {
  _id: LISTING_ID,
  name: 'Private Glamping',
  available: false,
};

const paidEvent = {
  _id: 'event-1',
  name: 'Regeneration Week',
  slug: 'regeneration-week',
  paid: true,
  start: '2026-06-01',
  end: '2026-06-10',
};

const ticketOptions = [
  {
    _id: 'ticket-1',
    name: '3-day Ticket (At Cost)',
    price: 60,
    currency: 'EUR',
    limit: 52,
    available: 52,
  },
];

const renderPage = (props: Record<string, unknown> = {}) =>
  renderWithNextIntl(
    <StayCreatePage
      bookingSettings={
        { enabled: true, minDuration: 1, memberMinDuration: 1 } as any
      }
      generalConfig={null}
      volunteerConfig={null}
      calendarBlockingEvents={[blockingEvent]}
      {...(props as any)}
    />,
  );

const teamToggle = () =>
  screen.queryByRole('checkbox', { name: /book for the team/i });

const lastSearchPayload = () => {
  const calls = (searchStays as jest.Mock).mock.calls;
  return calls[calls.length - 1][0];
};

const blockedNotice = () =>
  screen.queryAllByText(/those dates are reserved for an event/i);

describe('/stay/create team bookings', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockIsAuthLoading = false;
    mockUser = { _id: USER_ID, roles: ['member', 'space-host'] };
    mockQuery = { start: '2026-06-02', end: '2026-06-04', adults: '2' };
    (searchStays as jest.Mock).mockResolvedValue({
      results: [listing],
      duration: 2,
    });
    (createStay as jest.Mock).mockResolvedValue({ _id: 'stay-1' });
  });

  it('searches without the flag until a staff member asks for a team booking', async () => {
    renderPage();

    await waitFor(() => expect(searchStays).toHaveBeenCalledTimes(1));
    expect(lastSearchPayload()).not.toHaveProperty('isTeamBooking');

    await userEvent.click(teamToggle() as HTMLElement);

    await waitFor(() => expect(searchStays).toHaveBeenCalledTimes(2));
    expect(lastSearchPayload()).toMatchObject({
      start: '2026-06-02',
      end: '2026-06-04',
      isTeamBooking: true,
    });
  });

  it('keeps the choice in the url so it survives the signup detour', async () => {
    renderPage();

    await waitFor(() => expect(searchStays).toHaveBeenCalledTimes(1));
    await userEvent.click(teamToggle() as HTMLElement);

    await waitFor(() => {
      const calls = routerReplace.mock.calls;
      expect(calls[calls.length - 1][0].query.isTeamBooking).toBe('true');
    });
  });

  it('drops the blocked-dates notice for a team booking', async () => {
    mockQuery = { ...mockQuery, isTeamBooking: 'true' };
    renderPage();

    await waitFor(() => expect(searchStays).toHaveBeenCalledTimes(1));
    expect(lastSearchPayload()).toMatchObject({ isTeamBooking: true });
    expect(blockedNotice()).toHaveLength(0);
  });

  it('still explains the block to a guest who is not staff', async () => {
    mockUser = { _id: 'user-2', roles: ['member'] };
    mockQuery = { ...mockQuery, isTeamBooking: 'true' };
    renderPage();

    await waitFor(() => expect(searchStays).toHaveBeenCalledTimes(1));
    expect(lastSearchPayload()).not.toHaveProperty('isTeamBooking');
    expect(teamToggle()).not.toBeInTheDocument();
    await waitFor(() => expect(blockedNotice().length).toBeGreaterThan(0));
  });

  it('waits for the roles before the first search', async () => {
    mockIsAuthLoading = true;
    mockQuery = { ...mockQuery, isTeamBooking: 'true' };
    const { rerender } = renderPage();

    await waitFor(() => expect(searchStays).not.toHaveBeenCalled());

    mockIsAuthLoading = false;
    rerender(
      <StayCreatePage
        bookingSettings={
          { enabled: true, minDuration: 1, memberMinDuration: 1 } as any
        }
        generalConfig={null}
        volunteerConfig={null}
        calendarBlockingEvents={[blockingEvent]}
      />,
    );

    await waitFor(() => expect(searchStays).toHaveBeenCalledTimes(1));
    expect(lastSearchPayload()).toMatchObject({ isTeamBooking: true });
  });

  it('books beds for the whole party the ticket modal sold to', async () => {
    mockQuery = {
      start: '2026-06-02',
      end: '2026-06-04',
      adults: '3',
      eventId: 'event-1',
      ticketOption: '3-day Ticket (At Cost)',
    };
    (searchStays as jest.Mock).mockResolvedValue({
      results: [{ ...listing, available: true }],
      duration: 2,
    });
    renderPage({ event: paidEvent, ticketOptions });

    await waitFor(() => expect(searchStays).toHaveBeenCalledTimes(1));
    expect(lastSearchPayload()).toMatchObject({ adults: 3 });

    const bookButton = await screen.findByRole('button', {
      name: /book|select|reserve|continue/i,
    });
    await userEvent.click(bookButton);

    await waitFor(() => expect(createStay).toHaveBeenCalledTimes(1));
    expect((createStay as jest.Mock).mock.calls[0][0]).toMatchObject({
      adults: 3,
      eventId: 'event-1',
    });
  });

  it('creates the draft as a team stay', async () => {
    mockQuery = { ...mockQuery, isTeamBooking: 'true' };
    (searchStays as jest.Mock).mockResolvedValue({
      results: [{ ...listing, available: true }],
      duration: 2,
    });
    renderPage();

    await waitFor(() => expect(searchStays).toHaveBeenCalledTimes(1));
    const bookButton = await screen.findByRole('button', {
      name: /book|select|reserve|continue/i,
    });
    await userEvent.click(bookButton);

    await waitFor(() => expect(createStay).toHaveBeenCalledTimes(1));
    expect((createStay as jest.Mock).mock.calls[0][0]).toMatchObject({
      listingId: LISTING_ID,
      isTeamBooking: true,
    });
  });
});

describe('/stay/create event stay dates', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockIsAuthLoading = false;
    mockUser = { _id: USER_ID, roles: ['member'] };
    mockQuery = { adults: '1', eventId: 'event-1' };
    (searchStays as jest.Mock).mockResolvedValue({ results: [], duration: 3 });
  });

  it("searches from the event's first day in the property's time zone", async () => {
    // Noon UTC on April 13 is already April 14 at UTC+14, and April 13 in any browser zone up to UTC+11.
    renderPage({
      event: {
        ...paidEvent,
        start: '2030-04-13T12:00:00.000Z',
        end: '2030-04-16T12:00:00.000Z',
      },
      ticketOptions,
      generalConfig: { timeZone: 'Pacific/Kiritimati' },
    });

    await waitFor(() => expect(searchStays).toHaveBeenCalled());
    expect(lastSearchPayload()).toMatchObject({
      start: '2030-04-14',
      end: '2030-04-17',
    });
    expect(mockSearchBarProps).toMatchObject({
      initialStart: '2030-04-14',
      eventStartDate: '2030-04-14',
      forcedArrivalDay: '2030-04-14',
    });
  });
});

describe('/stay/create friends bookings', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockIsAuthLoading = false;
    mockUser = { _id: USER_ID, roles: ['member'] };
    mockQuery = {
      start: '2026-06-02',
      end: '2026-06-04',
      adults: '2',
      isFriendsBooking: 'true',
      friendEmails: 'ada@example.com,bob@example.com',
    };
    (searchStays as jest.Mock).mockResolvedValue({
      results: [{ ...listing, available: true }],
      duration: 2,
    });
    (createStay as jest.Mock).mockResolvedValue({ _id: 'stay-1' });
  });

  it('keeps the friends in the url after the first search', async () => {
    renderPage();

    await waitFor(() => expect(searchStays).toHaveBeenCalledTimes(1));
    expect(lastSearchPayload()).toMatchObject({ isFriendsBooking: true });
    const calls = routerReplace.mock.calls;
    expect(calls[calls.length - 1][0].query).toMatchObject({
      isFriendsBooking: 'true',
      friendEmails: 'ada@example.com,bob@example.com',
    });
  });

  it('creates the draft as a friends booking', async () => {
    renderPage();

    await waitFor(() => expect(searchStays).toHaveBeenCalledTimes(1));
    const bookButton = await screen.findByRole('button', {
      name: /book|select|reserve|continue/i,
    });
    await userEvent.click(bookButton);

    await waitFor(() => expect(createStay).toHaveBeenCalledTimes(1));
    expect((createStay as jest.Mock).mock.calls[0][0]).toMatchObject({
      listingId: LISTING_ID,
      isFriendsBooking: true,
      friendEmails: 'ada@example.com,bob@example.com',
    });
  });

  it('round-trips a friends booking through Back into createStay', async () => {
    const href = buildStayCreateHrefFromStay({
      _id: 'stay-0',
      start: '2026-06-02T00:00:00.000Z',
      end: '2026-06-04T00:00:00.000Z',
      adults: 2,
      listing: 'listing-0',
      isFriendsBooking: true,
      friendEmails: [' ada+trips@example.com', 'bob@example.com '],
    } as unknown as Stay);
    mockQuery = Object.fromEntries(
      new URL(href, 'https://x.test').searchParams,
    );
    renderPage();

    await waitFor(() => expect(searchStays).toHaveBeenCalledTimes(1));
    const bookButton = await screen.findByRole('button', {
      name: /book|select|reserve|continue/i,
    });
    await userEvent.click(bookButton);

    await waitFor(() => expect(createStay).toHaveBeenCalledTimes(1));
    expect((createStay as jest.Mock).mock.calls[0][0]).toMatchObject({
      isFriendsBooking: true,
      friendEmails: 'ada+trips@example.com,bob@example.com',
    });
  });

  it('shows who the booking is for', async () => {
    renderPage();

    await waitFor(() => expect(searchStays).toHaveBeenCalledTimes(1));
    const banner = await screen.findByTestId('friends-booking-block');
    expect(banner).toHaveTextContent('Booking for friends');
    expect(banner).toHaveTextContent(
      'Booking for: ada@example.com, bob@example.com',
    );
    const emailLine = screen.getByText(
      'Booking for: ada@example.com, bob@example.com',
    );
    expect(emailLine).toHaveAttribute('data-ph-mask');
    expect(emailLine).toHaveClass('ph-no-capture');
  });

  it.each([
    ['more friends than adults', { adults: '1' }, /at least 2 adults/i],
    [
      "the booker's own email",
      { friendEmails: 'ada@example.com,Me@Example.com' },
      /not your own/i,
    ],
  ])('blocks %s before the draft', async (_, query, message) => {
    mockUser = { ...mockUser, email: 'me@example.com' };
    mockQuery = { ...mockQuery, ...query };
    renderPage();

    await waitFor(() => expect(searchStays).toHaveBeenCalledTimes(1));
    expect(screen.getByText(message)).toBeInTheDocument();
    await userEvent.click(
      await screen.findByRole('button', {
        name: /book|select|reserve|continue/i,
      }),
    );
    expect(createStay).not.toHaveBeenCalled();
  });

  it('shows no friends banner on a booking for yourself', async () => {
    mockQuery = { start: '2026-06-02', end: '2026-06-04', adults: '2' };
    renderPage();

    await waitFor(() => expect(searchStays).toHaveBeenCalledTimes(1));
    expect(
      screen.queryByTestId('friends-booking-block'),
    ).not.toBeInTheDocument();
  });
});

describe('/stay/create hourly listings', () => {
  const nightly = {
    _id: LISTING_ID,
    name: 'Private Glamping',
    available: true,
  };
  const sauna = {
    _id: 'listing-2',
    name: 'Sauna',
    priceDuration: 'hour',
    fiatHourlyPrice: { val: 10, cur: 'EUR' },
  };

  beforeEach(() => {
    jest.clearAllMocks();
    mockIsAuthLoading = false;
    mockUser = { _id: USER_ID, roles: [] };
    mockQuery = {
      start: '2026-07-02',
      end: '2026-07-04',
      adults: '2',
      listingId: 'listing-2',
    };
    (searchStays as jest.Mock).mockResolvedValue({
      results: [nightly, sauna],
      duration: 2,
    });
    (checkStayListingAvailability as jest.Mock).mockResolvedValue({
      results: true,
      availability: [{ hour: '09:00', isAvailable: true }],
    });
    (createStay as jest.Mock).mockResolvedValue({ _id: 'stay-9' });
  });

  it('books a focused hourly listing for the hours picked, without food', async () => {
    const user = userEvent.setup();
    renderPage({
      bookingSettings: {
        enabled: true,
        minDuration: 1,
        foodOptionEnabled: true,
      },
      defaultGuestFoodOptionId: 'food-1',
    });

    await user.click(await screen.findByRole('button', { name: 'pick day' }));
    expect(screen.queryByTestId('search-bar')).not.toBeInTheDocument();
    expect(checkStayListingAvailability).toHaveBeenCalledWith(
      'listing-2',
      expect.objectContaining({ start: '2026-07-03 00:00', adults: 2 }),
    );
    const reserve = screen.getByRole('button', { name: 'Reserve' });
    expect(reserve).toBeDisabled();

    await user.click(screen.getByRole('button', { name: 'pick hours' }));
    expect(screen.getByText(/for 2 hours/)).toBeInTheDocument();
    await user.click(reserve);

    expect(createStay).toHaveBeenCalledWith(
      expect.objectContaining({
        listingId: 'listing-2',
        start: '2026-07-03 10:00',
        end: '2026-07-03 12:00',
        adults: 2,
      }),
    );
    expect((createStay as jest.Mock).mock.calls[0][0]).not.toHaveProperty(
      'foodOption',
    );
    await waitFor(() =>
      expect(routerPush).toHaveBeenCalledWith(
        expect.stringContaining('stay-9'),
      ),
    );
  });
  it('lets the guest change the adults, and refetches the hours for them', async () => {
    const user = userEvent.setup();
    renderPage();

    await user.click(await screen.findByRole('button', { name: 'pick day' }));
    const row = screen.getByText('Adults').parentElement!;
    const [, plus] = within(row).getAllByRole('button');
    await user.click(plus);

    expect(checkStayListingAvailability).toHaveBeenLastCalledWith(
      'listing-2',
      expect.objectContaining({ adults: 3 }),
    );
    await user.click(screen.getByRole('button', { name: 'pick hours' }));
    await user.click(screen.getByRole('button', { name: 'Reserve' }));
    expect(createStay).toHaveBeenCalledWith(
      expect.objectContaining({ adults: 3 }),
    );
  });
});

describe('/stay/create focused on one listing', () => {
  const treeHouse = { _id: LISTING_ID, name: 'Tree House', available: true };
  const sharedGlamping = {
    _id: 'listing-2',
    name: 'Shared Glamping',
    available: true,
  };

  beforeEach(() => {
    jest.clearAllMocks();
    mockIsAuthLoading = false;
    mockUser = { _id: USER_ID, roles: ['member'] };
    mockQuery = {
      start: '2026-10-02',
      end: '2026-10-15',
      adults: '1',
      listingId: LISTING_ID,
    };
    routerReplace.mockImplementation(
      async (url: { query?: Record<string, string> }) => {
        if (url?.query) mockQuery = url.query;
        return true;
      },
    );
    (searchStays as jest.Mock).mockResolvedValue({
      results: [treeHouse, sharedGlamping],
      duration: 13,
    });
  });

  afterEach(() => routerReplace.mockReset());

  it('lets the guest drop the preselected listing and see every accommodation', async () => {
    const user = userEvent.setup();
    renderPage();

    expect(
      await screen.findByRole('heading', { level: 3, name: 'Tree House' }),
    ).toBeInTheDocument();
    expect(screen.queryByText('Shared Glamping')).not.toBeInTheDocument();

    await user.click(
      screen.getByRole('button', { name: 'Show all accommodation' }),
    );

    expect(await screen.findByText('Shared Glamping')).toBeInTheDocument();
    expect(mockQuery).not.toHaveProperty('listingId');
    expect(searchStays).toHaveBeenCalledTimes(2);
  });

  it('searches every accommodation even before the searched dates reach the URL', async () => {
    mockQuery = { adults: '1', listingId: LISTING_ID };
    routerReplace.mockImplementationOnce(() => new Promise(() => {}));
    const user = userEvent.setup();
    renderPage();

    await user.click(
      await screen.findByRole('button', { name: 'Show all accommodation' }),
    );

    expect(await screen.findByText('Shared Glamping')).toBeInTheDocument();
    expect(mockQuery).not.toHaveProperty('listingId');
  });

  it('shows a refused search as the refusal, not as nothing found', async () => {
    (searchStays as jest.Mock).mockRejectedValue(
      new Error('Arrival is closed on this day'),
    );
    renderPage();

    await screen.findByRole('button', { name: 'Show all accommodation' });
    expect(
      screen.queryByText('No accommodations found'),
    ).not.toBeInTheDocument();
  });

  it('waits for the roles before searching the default dates', async () => {
    mockIsAuthLoading = true;
    mockQuery = { adults: '1', listingId: LISTING_ID };
    const { rerender } = renderPage();

    await waitFor(() => expect(searchStays).not.toHaveBeenCalled());

    mockIsAuthLoading = false;
    rerender(
      <StayCreatePage
        bookingSettings={
          { enabled: true, minDuration: 1, memberMinDuration: 1 } as any
        }
        generalConfig={null}
        volunteerConfig={null}
        calendarBlockingEvents={[blockingEvent]}
      />,
    );

    await waitFor(() => expect(searchStays).toHaveBeenCalled());
  });

  it('offers every accommodation when the preselected listing cannot be shown', async () => {
    (searchStays as jest.Mock).mockResolvedValue({
      results: [sharedGlamping],
      duration: 13,
    });
    const user = userEvent.setup();
    renderPage();

    await user.click(
      await screen.findByRole('button', { name: 'Show all accommodation' }),
    );

    expect(await screen.findByText('Shared Glamping')).toBeInTheDocument();
    expect(mockQuery).not.toHaveProperty('listingId');
  });
});
