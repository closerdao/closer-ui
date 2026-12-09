import type { ComponentType } from 'react';

import { cleanup, screen, waitFor } from '@testing-library/react';

import StayBookingSummaryPage from '../pages/stay/[slug]/index';
import type { Booking } from '../types';
import { getHostNotes } from '../utils/stays.api';
import { renderWithNextIntl } from './utils';

let mockUser = { _id: 'guest_1', roles: [] as string[] };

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

const formLabel = 'Already paid in crypto? Paste the transaction hash';
const panelTitle = 'Crypto payments to confirm';

const stay = (over: Record<string, unknown> = {}) =>
  ({
    _id: 'stay_1',
    status: 'pending-payment',
    createdBy: 'guest_1',
    start: '2027-01-10T00:00:00.000Z',
    end: '2027-01-12T00:00:00.000Z',
    created: '2026-09-01T00:00:00.000Z',
    adults: 1,
    fiatTarget: { val: 100, cur: 'EUR' },
    fiatPaid: { val: 0, cur: 'EUR' },
    cryptoPaymentClaims: [
      {
        txHash: `0x${'c'.repeat(64)}`,
        status: 'pending',
        receivedAmount: 100,
        sender: '0xsender',
        senderIsGuestWallet: true,
      },
    ],
    ...over,
  }) as unknown as Booking;

const renderPage = async (booking: Booking) => {
  const Page = StayBookingSummaryPage as unknown as ComponentType<
    Record<string, unknown>
  >;
  renderWithNextIntl(
    <Page booking={booking} bookingConfig={{ enabled: true }} />,
  );
  await waitFor(() => expect(screen.getByText(/stay_1/)).toBeInTheDocument());
};

describe('stay detail crypto payment claims', () => {
  const featureBooking = process.env.NEXT_PUBLIC_FEATURE_BOOKING;
  beforeAll(() => {
    process.env.NEXT_PUBLIC_FEATURE_BOOKING = 'true';
  });
  afterAll(() => {
    process.env.NEXT_PUBLIC_FEATURE_BOOKING = featureBooking;
  });

  it('shows the owner the form while fiat is owed, and not the host panel', async () => {
    mockUser = { _id: 'guest_1', roles: [] };
    await renderPage(stay());

    expect(screen.getByLabelText(formLabel)).toBeInTheDocument();
    expect(
      screen.getByText('Waiting for the host to confirm'),
    ).toBeInTheDocument();
    expect(screen.queryByText(panelTitle)).not.toBeInTheDocument();
  });

  it('hides the form from the owner once nothing is owed, keeping the claims', async () => {
    mockUser = { _id: 'guest_1', roles: [] };
    await renderPage(
      stay({ status: 'paid', fiatPaid: { val: 100, cur: 'EUR' } }),
    );

    expect(screen.queryByLabelText(formLabel)).not.toBeInTheDocument();
    expect(
      screen.getByText('Waiting for the host to confirm'),
    ).toBeInTheDocument();
  });

  it('hides the form from the owner in a status that takes no payment', async () => {
    mockUser = { _id: 'guest_1', roles: [] };
    await renderPage(stay({ status: 'pending' }));

    expect(screen.queryByLabelText(formLabel)).not.toBeInTheDocument();
    expect(
      screen.getByText('Waiting for the host to confirm'),
    ).toBeInTheDocument();
  });

  it('shows a host the panel and not the form', async () => {
    mockUser = { _id: 'host_1', roles: ['space-host'] };
    await renderPage(stay());

    expect(screen.getByText(panelTitle)).toBeInTheDocument();
    expect(screen.queryByLabelText(formLabel)).not.toBeInTheDocument();
    expect(getHostNotes).toHaveBeenCalled();
  });

  it('shows another guest on the stay neither, where the owner sees the form', async () => {
    const coGuestStay = stay({ guests: ['guest_2'] });
    mockUser = { _id: 'guest_1', roles: [] };
    await renderPage(coGuestStay);
    expect(screen.getByLabelText(formLabel)).toBeInTheDocument();
    cleanup();

    mockUser = { _id: 'guest_2', roles: [] };
    await renderPage(coGuestStay);

    expect(screen.queryByLabelText(formLabel)).not.toBeInTheDocument();
    expect(screen.queryByText(panelTitle)).not.toBeInTheDocument();
    expect(
      screen.queryByText('Waiting for the host to confirm'),
    ).not.toBeInTheDocument();
  });
});
