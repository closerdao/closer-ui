import React from 'react';

import BookingListPreview from '../components/BookingListPreview/BookingListPreview';

import { screen } from '@testing-library/react';
import { fromJS } from 'immutable';

import { renderWithNextIntl } from './utils';

const host = { _id: 'host1', roles: ['space-host'] };
let mockUser: { _id: string; roles: string[] } = host;

jest.mock('../contexts/auth', () => ({
  useAuth: () => ({ user: mockUser }),
}));

beforeEach(() => {
  mockUser = host;
});

jest.mock('../contexts/platform', () => ({
  usePlatform: () => ({ platform: { bookings: {} } }),
}));

const stay = (overrides: Record<string, unknown> = {}) =>
  fromJS({
    _id: '6aac49ae0000000000000001',
    status: 'paid',
    start: '2026-09-20T00:00:00.000Z',
    end: '2026-09-24T00:00:00.000Z',
    created: '2026-09-01T00:00:00.000Z',
    createdBy: 'guest1',
    guests: ['guest1', 'guest2'],
    adults: 2,
    ...overrides,
  });

const renderPreview = (
  props: Partial<React.ComponentProps<typeof BookingListPreview>> = {},
) =>
  renderWithNextIntl(
    <BookingListPreview
      booking={stay()}
      listing={{ name: 'Small Glamping', private: true, quantity: 1 }}
      userInfo={null}
      guestInfo={[{ id: 'guest2' }]}
      eventName=""
      volunteerName=""
      link={null}
      {...props}
    />,
  );

describe('booking card guest names', () => {
  it('shows a placeholder bar while names load, not a bare avatar', () => {
    renderPreview({ isLoadingUsers: true });

    expect(screen.getAllByTestId('user-name-loading')).toHaveLength(2);
    expect(screen.queryByText('Unknown guest')).not.toBeInTheDocument();
  });

  it('says Unknown guest when a lookup finds nobody', () => {
    renderPreview();

    expect(screen.getAllByText('Unknown guest')).toHaveLength(2);
    expect(
      screen.getAllByRole('link', { name: /Unknown guest/ })[0],
    ).toHaveAttribute('href', '/members/guest1');
  });

  it('shows the names it found', () => {
    renderPreview({
      userInfo: { name: 'Ada' },
      guestInfo: [{ id: 'guest2', name: 'Bo' }],
    });

    expect(screen.getByText('Ada')).toBeInTheDocument();
    expect(screen.getByText('Bo')).toBeInTheDocument();
  });
});

describe('booking card presence', () => {
  it('shows when the guest checked in', () => {
    renderPreview({
      booking: stay({ checkedIn: '2026-09-20T14:05:00.000Z' }),
    });

    expect(screen.getByText(/Checked in \d\d:05/)).toBeInTheDocument();
  });

  it('shows the check-out once there is one', () => {
    renderPreview({
      booking: stay({
        checkedIn: '2026-09-20T14:05:00.000Z',
        checkedOut: '2026-09-24T10:30:00.000Z',
      }),
    });

    expect(screen.getByText(/Checked out \d\d:30/)).toBeInTheDocument();
    expect(screen.queryByText(/Checked in \d/)).not.toBeInTheDocument();
  });

  it('shows no presence badge before check-in', () => {
    renderPreview();

    expect(screen.queryByText(/Checked (in|out) \d/)).not.toBeInTheDocument();
  });
});

describe('booking card people', () => {
  const friendsStay = (overrides: Record<string, unknown> = {}) =>
    stay({
      createdBy: 'booker1',
      guests: ['friend1'],
      isFriendsBooking: true,
      adults: 1,
      ...overrides,
    });

  it('shows the booker as the guest, with their diet, on their own stay', () => {
    renderPreview({
      booking: stay({ paidBy: 'payer1' }),
      userInfo: { name: 'Ada', diet: 'vegan' },
      guestInfo: [],
    });

    expect(screen.getByRole('link', { name: /Ada/ })).toHaveAttribute(
      'href',
      '/members/guest1',
    );
    expect(screen.getByText('Diet: vegan')).toBeInTheDocument();
    expect(screen.queryByText('Booked by')).not.toBeInTheDocument();
    expect(screen.queryByText('Paid by')).not.toBeInTheDocument();
  });

  it('shows a friends booking guest with their own diet, the booker apart', () => {
    renderPreview({
      booking: friendsStay(),
      userInfo: { name: 'Ada', diet: 'meat' },
      guestInfo: [{ id: 'friend1', name: 'Bo', diet: 'vegan' }],
    });

    expect(screen.getByText('Diet: vegan')).toBeInTheDocument();
    expect(screen.queryByText('Diet: meat')).not.toBeInTheDocument();
    expect(screen.getByText('Booked by').nextSibling).toHaveTextContent('Ada');
    expect(screen.queryByText('Paid by')).not.toBeInTheDocument();
  });

  it('names the payer apart, only when one is given', () => {
    renderPreview({
      booking: friendsStay({ paidBy: 'friend1' }),
      userInfo: { name: 'Ada' },
      guestInfo: [{ id: 'friend1', name: 'Bo' }],
      payerInfo: { id: 'friend1', name: 'Bo' },
    });

    const paidBy = screen.getByText('Paid by').nextSibling;
    expect(paidBy).toHaveTextContent('Bo');
    expect(paidBy?.firstChild).toHaveAttribute('href', '/members/friend1');
  });

  it('hides diets from guests looking at their own list', () => {
    mockUser = { _id: 'guest1', roles: [] };
    renderPreview({ userInfo: { name: 'Ada', diet: 'vegan' } });

    expect(screen.queryByText('Diet: vegan')).not.toBeInTheDocument();
  });
});

describe('booking card payment', () => {
  const unpaid = (overrides: Record<string, unknown> = {}) =>
    stay({ status: 'confirmed', createdBy: 'booker1', ...overrides });
  const payButton = () =>
    screen.queryByRole('button', { name: 'Complete payment' });

  it('lets a friends booking guest pay', () => {
    mockUser = { _id: 'friend1', roles: [] };
    renderPreview({
      booking: unpaid({ guests: ['friend1'], isFriendsBooking: true }),
    });

    expect(payButton()).toBeInTheDocument();
  });

  it('does not let a co-guest pay', () => {
    mockUser = { _id: 'friend1', roles: [] };
    renderPreview({ booking: unpaid({ guests: ['friend1'] }) });

    expect(payButton()).not.toBeInTheDocument();
  });
});
