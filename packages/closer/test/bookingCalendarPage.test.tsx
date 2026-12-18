import React from 'react';

import { fireEvent, screen } from '@testing-library/react';

import BookingsCalendarPage from '../pages/bookings/calendar';
import { trpcMock } from './trpcMock';
import { renderWithNextIntl } from './utils';

jest.mock('../components/Dashboard/AdminLayout', () => ({
  __esModule: true,
  default: ({ children }: { children: React.ReactNode }) => (
    <div>{children}</div>
  ),
}));
jest.mock('../components/BookingActionsDropdown', () => ({
  __esModule: true,
  default: () => null,
}));
jest.mock('../contexts/auth', () => ({
  useAuth: () => ({ user: { _id: 'host', roles: ['space-host'] } }),
}));
const mockBookingConfig = { enabled: true };
jest.mock('../hooks/useConfig', () => ({
  useConfig: () => ({
    TIME_ZONE: 'Europe/Lisbon',
    booking: mockBookingConfig,
  }),
}));
jest.mock('../utils/trpc', () => require('./trpcMock').mockTrpcModule());

describe('booking calendar page', () => {
  const featureFlag = process.env.NEXT_PUBLIC_FEATURE_BOOKING;

  beforeEach(() => {
    process.env.NEXT_PUBLIC_FEATURE_BOOKING = 'true';
    trpcMock.event.list.query.mockResolvedValue([]);
  });

  afterEach(() => {
    mockBookingConfig.enabled = true;
    if (featureFlag === undefined)
      delete process.env.NEXT_PUBLIC_FEATURE_BOOKING;
    else process.env.NEXT_PUBLIC_FEATURE_BOOKING = featureFlag;
  });

  it('is not found while booking is switched off in config', async () => {
    mockBookingConfig.enabled = false;
    trpcMock.listing.list.query.mockResolvedValue([]);
    trpcMock.booking.inRange.query.mockResolvedValue([]);
    renderWithNextIntl(<BookingsCalendarPage />);

    expect(screen.queryByText('No bookings')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Status' })).toBeNull();
  });

  it('shows the error, not "No bookings", when listings cannot be read', async () => {
    trpcMock.listing.list.query.mockRejectedValue(
      new Error('Listings are down'),
    );
    trpcMock.booking.inRange.query.mockResolvedValue([]);
    renderWithNextIntl(<BookingsCalendarPage />);

    expect(await screen.findByText(/Listings are down/)).toBeInTheDocument();
    expect(screen.queryByText('No bookings')).not.toBeInTheDocument();
  });

  it('reads the stays of the default statuses, and of every status on request', async () => {
    trpcMock.listing.list.query.mockResolvedValue([
      { _id: 'l1', name: 'Garden room', private: true, quantity: 1 },
    ]);
    trpcMock.booking.inRange.query.mockResolvedValue([]);
    renderWithNextIntl(<BookingsCalendarPage />);

    await screen.findByText('No bookings');
    expect(trpcMock.booking.inRange.query).toHaveBeenLastCalledWith(
      expect.objectContaining({
        statuses: ['paid', 'checked-in', 'checked-out'],
      }),
    );

    fireEvent.click(screen.getByRole('button', { name: 'Status' }));
    fireEvent.click(screen.getByRole('button', { name: 'All' }));
    await screen.findByText('No bookings');
    expect(
      trpcMock.booking.inRange.query.mock.lastCall[0].statuses,
    ).toHaveLength(13);
  });
});
