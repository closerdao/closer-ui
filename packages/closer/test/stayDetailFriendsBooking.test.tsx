import type { ComponentType } from 'react';

import { screen } from '@testing-library/react';

import StayBookingSummaryPage from '../pages/stay/[slug]/index';
import type { Booking } from '../types';
import { fetchUser } from '../utils/users';
import { renderWithNextIntl } from './utils';

let currentUser: { _id: string; roles: string[] };

jest.mock('../contexts/auth', () => ({
  useAuth: () => ({ isAuthenticated: true, user: currentUser }),
}));

jest.mock('../contexts/platform', () => ({
  usePlatform: () => ({ platform: { bookings: {} } }),
}));

jest.mock('../utils/stays.api', () => ({
  ...jest.requireActual('../utils/stays.api'),
  getStay: jest.fn(),
  getHostNotes: jest.fn(() => Promise.resolve({})),
  getStayChanges: jest.fn(() =>
    Promise.resolve({ total: 0, page: 1, limit: 2, entries: [] }),
  ),
}));

jest.mock('../utils/users', () => ({
  ...jest.requireActual('../utils/users'),
  fetchUser: jest.fn(),
}));

jest.mock('../components/BookingCoGuests/StayCoGuests', () => ({
  __esModule: true,
  default: ({ guestIds }: { guestIds: string[] }) => (
    <div data-testid="stay-guests">{guestIds.join(',')}</div>
  ),
}));

jest.mock('../components/booking/hostActions/stayHostActions', () => ({
  __esModule: true,
  default: () => null,
}));

jest.mock('../components/booking/stayModifyFlow', () => ({
  __esModule: true,
  default: () => <div data-testid="stay-modify-flow" />,
}));

const LISTING_ID = 'listing_1';

const stay = {
  _id: 'stay_1',
  createdBy: 'booker_1',
  status: 'confirmed',
  listing: LISTING_ID,
  start: '2027-01-10T11:00:00.000Z',
  end: '2027-01-12T11:00:00.000Z',
  created: '2026-09-01T00:00:00.000Z',
  adults: 2,
};

const friendsStay = {
  ...stay,
  adults: 1,
  isFriendsBooking: true,
  guests: ['friend_1'],
};

const renderPage = (booking: Record<string, unknown>) => {
  const Page = StayBookingSummaryPage as unknown as ComponentType<
    Record<string, unknown>
  >;
  renderWithNextIntl(
    <Page
      booking={booking as unknown as Booking}
      listing={{ _id: LISTING_ID, priceDuration: 'night' }}
      bookingConfig={{ enabled: true }}
      bookingCreatedBy={{ _id: 'booker_1', screenname: 'Ada' }}
    />,
  );
};

const controls = () => ({
  payNow: screen.queryAllByRole('button', { name: 'Pay now' }),
  edit: screen.queryByTestId('stay-modify-flow'),
  cancel: screen.queryByRole('button', { name: /cancel booking/i }),
});

describe('stay page people and controls', () => {
  const featureBooking = process.env.NEXT_PUBLIC_FEATURE_BOOKING;
  beforeAll(() => {
    process.env.NEXT_PUBLIC_FEATURE_BOOKING = 'true';
  });
  afterAll(() => {
    if (featureBooking === undefined)
      delete process.env.NEXT_PUBLIC_FEATURE_BOOKING;
    else process.env.NEXT_PUBLIC_FEATURE_BOOKING = featureBooking;
  });
  beforeEach(() => {
    jest.clearAllMocks();
    (fetchUser as jest.Mock).mockResolvedValue({
      _id: 'payer_1',
      screenname: 'Cy',
    });
  });

  it('shows the booker as the guest with the extra adults on their own stay', () => {
    currentUser = { _id: 'booker_1', roles: [] };
    renderPage(stay);

    expect(screen.getByText('Ada +1')).toBeInTheDocument();
    expect(screen.queryByText('Booked by')).not.toBeInTheDocument();
    expect(screen.queryByText('Paid by')).not.toBeInTheDocument();
    expect(fetchUser).not.toHaveBeenCalled();
  });

  it('shows a friends booking guests, and the booker only as who booked', () => {
    currentUser = { _id: 'booker_1', roles: [] };
    renderPage(friendsStay);

    expect(screen.getByTestId('stay-guests')).toHaveTextContent('friend_1');
    expect(screen.queryByText(/Ada \+/)).not.toBeInTheDocument();
    expect(screen.getByText('Booked by').nextSibling).toHaveTextContent('Ada');
  });

  it('names who paid apart from the guests once it is recorded', async () => {
    currentUser = { _id: 'booker_1', roles: [] };
    renderPage({ ...friendsStay, paidBy: 'payer_1' });

    expect(await screen.findByText('Cy')).toBeInTheDocument();
    expect(screen.getByText('Paid by').nextSibling).toHaveTextContent('Cy');
    expect(fetchUser).toHaveBeenCalledWith('payer_1');
  });

  it('keeps edit, cancel and pay with the booker of a friends booking', () => {
    currentUser = { _id: 'booker_1', roles: [] };
    renderPage(friendsStay);

    expect(controls().payNow.length).toBeGreaterThan(0);
    expect(controls().edit).toBeInTheDocument();
    expect(controls().cancel).toBeInTheDocument();
  });

  it('lets the friend pay but not edit or cancel', () => {
    currentUser = { _id: 'friend_1', roles: [] };
    renderPage(friendsStay);

    expect(controls().payNow.length).toBeGreaterThan(0);
    expect(controls().edit).not.toBeInTheDocument();
    expect(controls().cancel).not.toBeInTheDocument();
  });

  it('lets a payer who did not book pay but not edit or cancel', () => {
    currentUser = { _id: 'payer_1', roles: [] };
    renderPage({ ...stay, paidBy: 'payer_1' });

    expect(controls().payNow.length).toBeGreaterThan(0);
    expect(controls().edit).not.toBeInTheDocument();
    expect(controls().cancel).not.toBeInTheDocument();
  });
});
