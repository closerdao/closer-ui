import type { ComponentType, ReactNode } from 'react';

import { fireEvent, screen, waitFor } from '@testing-library/react';

import { WalletDispatch, WalletState } from '../contexts/wallet';
import StayPaymentPage from '../pages/stay/[slug]/payment';
import type { Stay } from '../types/stay';
import { fetchListing } from '../utils/listings';
import { checkoutStayWithStripe } from '../utils/stayStripeCheckout';
import { getStay } from '../utils/stays.api';
import { renderWithNextIntl } from './utils';

let cachedConfigs: Record<string, unknown> = {};

jest.mock('../utils/cachedConfig.helpers', () => {
  const actual = jest.requireActual('../utils/cachedConfig.helpers');
  return {
    ...actual,
    getCachedConfig: (slug: string) =>
      Object.prototype.hasOwnProperty.call(cachedConfigs, slug)
        ? cachedConfigs[slug]
        : actual.getCachedConfig(slug),
  };
});

const mockReplace = jest.fn();

jest.mock('next/router', () => ({
  useRouter: () => ({
    query: { slug: 'stay_1' },
    isReady: true,
    replace: mockReplace,
    push: jest.fn(),
    asPath: '/stay/stay_1/payment',
  }),
}));

jest.mock('../hooks/useStayRouteId', () => ({
  useStayRouteId: () => ({
    stayId: 'stay_1',
    isNotFound: false,
    isResolving: false,
  }),
}));

jest.mock('../contexts/auth', () => ({
  useAuth: () => ({
    isAuthenticated: true,
    user: { _id: 'guest_1', roles: [], email: 'g@local.dev' },
  }),
}));

jest.mock('../utils/listings', () => ({
  fetchListing: jest.fn(),
}));

jest.mock('../utils/stays.api', () => ({
  ...jest.requireActual('../utils/stays.api'),
  getStay: jest.fn(),
}));

jest.mock('@stripe/react-stripe-js', () => ({
  Elements: ({ children }: { children: ReactNode }) => <>{children}</>,
  CardElement: ({
    onChange,
  }: {
    onChange?: (event: { complete: boolean }) => void;
  }) => (
    <button type="button" onClick={() => onChange?.({ complete: true })}>
      Fill card
    </button>
  ),
  useStripe: () => null,
  useElements: () => null,
}));

jest.mock('../components/WalletPayButton', () => ({
  __esModule: true,
  default: ({
    isEnabled,
    onPaymentMethod,
  }: {
    isEnabled: boolean;
    onPaymentMethod: (id: string, complete: () => void) => void;
  }) => (
    <button
      type="button"
      disabled={!isEnabled}
      onClick={() => onPaymentMethod('pm_wallet', () => undefined)}
    >
      Wallet pay
    </button>
  ),
}));

jest.mock('../components/booking/stayPaymentTokenCreditControls', () => ({
  StayPaymentTokenCreditControls: () => <div>Stake controls</div>,
}));

jest.mock('../utils/stayStripeCheckout', () => ({
  checkoutStayWithStripe: jest.fn(),
}));

const mockedGetStay = getStay as jest.Mock;

// A paid stay with a live extension the guest pays for: 80 by card, plus tokens or credits.
const heldStay = (quote: Record<string, number>, extra = {}): Stay =>
  ({
    _id: 'stay_1',
    status: 'paid',
    createdBy: 'guest_1',
    start: '2027-03-01T15:00:00.000Z',
    end: '2027-03-04T11:00:00.000Z',
    duration: 3,
    adults: 1,
    created: '2027-01-01T00:00:00.000Z',
    updated: '2027-01-01T00:00:00.000Z',
    pendingModification: {
      id: 'hold_1',
      type: 'dates',
      status: 'pending-payment',
      requestedBy: 'guest_1',
      requestedAt: '2027-01-01T00:00:00.000Z',
      expiresAt: '2099-01-01T00:00:00.000Z',
      overrides: { end: '2027-03-06' },
      quote: { fiatDelta: 80, currency: 'EUR', ...quote },
      ...extra,
    },
  }) as unknown as Stay;

const villagePayment = {
  cardPayment: true,
  connectStatus: 'active',
  webhookLive: true,
  connectedAccounts: [{ id: 'acct_test', name: 'Test village' }],
  defaultConnectedAccountId: 'acct_test',
  connectedAccountId: 'acct_test',
};

const walletState = {
  library: null,
  account: null,
  isWalletConnected: false,
  isCorrectNetwork: false,
};

const walletDispatch = {
  connectWallet: async () => null,
  switchNetwork: async () => undefined,
  updateWalletBalance: () => undefined,
};

const renderPage = (bookingSettings: object = { enabled: true }) => {
  const Page = StayPaymentPage as unknown as ComponentType<
    Record<string, unknown>
  >;
  return renderWithNextIntl(
    <WalletState.Provider value={walletState}>
      <WalletDispatch.Provider value={walletDispatch}>
        <Page bookingSettings={bookingSettings} generalConfig={null} />
      </WalletDispatch.Provider>
    </WalletState.Provider>,
  );
};

describe('/stay/[slug]/payment with a held change', () => {
  const featureBooking = process.env.NEXT_PUBLIC_FEATURE_BOOKING;
  beforeAll(() => {
    process.env.NEXT_PUBLIC_FEATURE_BOOKING = 'true';
  });
  afterAll(() => {
    process.env.NEXT_PUBLIC_FEATURE_BOOKING = featureBooking;
  });
  beforeEach(() => {
    cachedConfigs = {
      payment: villagePayment,
      'accounting-entities': { enabled: true, elements: [] },
    };
  });

  it('shows bookings as not enabled while the booking config switch is off', async () => {
    mockedGetStay.mockResolvedValue(heldStay({ tokensDelta: 2 }));
    renderPage({ enabled: false });

    expect(
      await screen.findByText('Bookings are not enabled on this platform.'),
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Pay now' })).toBeNull();
  });

  it('holds the card and wallet until the tokens for the change are staked', async () => {
    mockedGetStay.mockResolvedValue(heldStay({ tokensDelta: 2 }));
    renderPage();

    expect(
      await screen.findByText(/Stake the tokens for your new nights first/),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Pay now' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Wallet pay' })).toBeDisabled();
  });

  it('lets the card pay once the stake is verified', async () => {
    mockedGetStay.mockResolvedValue(
      heldStay(
        { tokensDelta: 2 },
        {
          stake: { lockedStakeVal: 5, verifiedAt: '2027-01-01T00:00:00.000Z' },
        },
      ),
    );
    renderPage();

    fireEvent.click(await screen.findByRole('button', { name: 'Fill card' }));
    expect(screen.getByRole('button', { name: 'Pay now' })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Wallet pay' })).toBeEnabled();
    expect(
      screen.queryByText(/Stake the tokens for your new nights first/),
    ).not.toBeInTheDocument();
  });

  it('says the card payment also spends the credits the change owes', async () => {
    mockedGetStay.mockResolvedValue(heldStay({ creditsDelta: 2 }));
    renderPage();

    expect(
      await screen.findByText(
        'Paying also spends 2 credits from your balance for this change.',
      ),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Fill card' }));
    expect(screen.getByRole('button', { name: 'Pay now' })).toBeEnabled();
  });

  it.each([
    ['night', true],
    ['hour', false],
  ])(
    'offers tokens and credits on a %sly listing: %s',
    async (priceDuration, offered) => {
      (fetchListing as jest.Mock).mockResolvedValue({
        _id: 'listing_1',
        name: 'Sauna',
        priceDuration,
      });
      mockedGetStay.mockResolvedValue({
        ...heldStay({ tokensDelta: 2 }),
        listing: 'listing_1',
      });
      renderPage();

      expect(await screen.findByText('Sauna')).toBeInTheDocument();
      expect(!!screen.queryByText('Stake controls')).toBe(offered);
    },
  );

  it('shows an hourly stay in hours with its times', async () => {
    (fetchListing as jest.Mock).mockResolvedValue({
      _id: 'listing_1',
      name: 'Sauna',
      priceDuration: 'hour',
    });
    mockedGetStay.mockResolvedValue({
      ...heldStay({}),
      listing: 'listing_1',
      start: '2027-03-01T10:00:00.000Z',
      end: '2027-03-01T12:00:00.000Z',
      duration: 2,
    });
    renderPage();

    expect(await screen.findByText('2 hours')).toBeInTheDocument();
    expect(screen.getByText(/2027-03-01.10:00/)).toBeInTheDocument();
    expect(screen.queryByText('Nights')).not.toBeInTheDocument();
  });

  it('goes to the confirmation when the server answers settled with no intent', async () => {
    const held = heldStay({});
    mockedGetStay
      .mockResolvedValueOnce(held)
      .mockResolvedValue({ ...held, pendingModification: null });
    jest.mocked(checkoutStayWithStripe).mockResolvedValue({
      status: 'ok',
      checkout: {
        paymentIntent: null,
        fiatAmount: 0,
        tokensAmount: 0,
        creditsSpent: 0,
        needsTokenStake: false,
        settled: true,
      },
    });
    renderPage();

    fireEvent.click(await screen.findByRole('button', { name: 'Wallet pay' }));

    await waitFor(() =>
      expect(mockReplace).toHaveBeenCalledWith('/stay/stay_1/confirmation'),
    );
  });

  it('keeps Pay disabled until the card details are complete', async () => {
    mockedGetStay.mockResolvedValue(heldStay({}));
    renderPage();

    expect(
      await screen.findByRole('button', { name: 'Pay now' }),
    ).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Fill card' }));
    expect(screen.getByRole('button', { name: 'Pay now' })).toBeEnabled();
  });
});
