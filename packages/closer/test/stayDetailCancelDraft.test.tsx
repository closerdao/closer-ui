import type { ComponentType } from 'react';

import { screen } from '@testing-library/react';

import StayBookingSummaryPage from '../pages/stay/[slug]/index';
import type { Booking } from '../types';
import { getStay } from '../utils/stays.api';
import { renderWithNextIntl } from './utils';

const GUEST_ID = 'guest_1';
let mockUser: { _id: string; roles: string[] };

jest.mock('../contexts/auth', () => ({
  useAuth: () => ({ isAuthenticated: true, user: mockUser }),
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

jest.mock('../components/booking/hostActions/stayHostActions', () => ({
  __esModule: true,
  default: () => null,
}));

jest.mock('../components/booking/stayModifyFlow', () => ({
  __esModule: true,
  default: () => null,
}));

const draft = {
  _id: 'stay_1',
  status: 'draft',
  createdBy: GUEST_ID,
  start: '2027-01-10T00:00:00.000Z',
  end: '2027-01-12T00:00:00.000Z',
  created: '2026-09-01T00:00:00.000Z',
  adults: 1,
};

const renderDraft = async () => {
  const Page = StayBookingSummaryPage as unknown as ComponentType<
    Record<string, unknown>
  >;
  renderWithNextIntl(
    <Page
      booking={draft as unknown as Booking}
      bookingConfig={{ enabled: true }}
    />,
  );
  await screen.findAllByText(/./);
};

const cancelButton = () =>
  screen.queryByRole('button', { name: /cancel booking/i });

describe('stay detail draft cancellation', () => {
  const featureBooking = process.env.NEXT_PUBLIC_FEATURE_BOOKING;
  beforeAll(() => {
    process.env.NEXT_PUBLIC_FEATURE_BOOKING = 'true';
  });
  afterAll(() => {
    process.env.NEXT_PUBLIC_FEATURE_BOOKING = featureBooking;
  });
  beforeEach(() => {
    (getStay as jest.Mock).mockResolvedValue(draft);
  });

  it.each([
    ['the owner', { _id: GUEST_ID, roles: [] }],
    ['an admin', { _id: 'admin_1', roles: ['admin'] }],
  ])('offers it to %s', async (_who, user) => {
    mockUser = user;
    await renderDraft();

    expect(
      await screen.findByRole('button', { name: /cancel booking/i }),
    ).toBeInTheDocument();
  });

  it('does not offer it to a host, who cannot delete the draft', async () => {
    mockUser = { _id: 'host_1', roles: ['space-host'] };
    await renderDraft();

    expect(cancelButton()).not.toBeInTheDocument();
  });
});
