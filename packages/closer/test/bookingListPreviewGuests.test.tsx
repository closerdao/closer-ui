import React from 'react';

import BookingListPreview from '../components/BookingListPreview/BookingListPreview';

import { screen } from '@testing-library/react';
import { fromJS } from 'immutable';

import { renderWithNextIntl } from './utils';

jest.mock('../contexts/auth', () => ({
  useAuth: () => ({ user: { _id: 'host1', roles: ['space-host'] } }),
}));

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
