import { useRouter } from 'next/router';

import type { ComponentType, ReactElement } from 'react';

import EventTicketModal from '../components/EventTicketModal/EventTicketModal';
import ProductCheckout from '../components/ProductCheckout';

import { fireEvent, screen, waitFor } from '@testing-library/react';

import { WalletProvider } from '../contexts/wallet';
import CreditsCheckoutPage from '../pages/credits/checkout';
import DonateCardPage from '../pages/donate/[saleId]/card';
import StayPaymentPage from '../pages/stay/[slug]/payment';
import StayCheckoutPage from '../pages/stay/create/stayCheckoutPage';
import SubscriptionsCheckoutPage from '../pages/subscriptions/checkout';
import { CloserCurrencies } from '../types';
import { trpcMock } from './trpcMock';
import { renderWithNextIntl } from './utils';

jest.mock('../utils/trpc', () => require('./trpcMock').mockTrpcModule());

jest.mock('../utils/posthog', () => ({
  ...jest.requireActual('../utils/posthog'),
  posthog: { captureException: jest.fn() },
}));

jest.mock('../contexts/auth', () => {
  const user = {
    _id: 'user_1',
    email: 'guest@example.com',
    screenname: 'Guest',
    roles: ['member'],
  };
  return {
    useAuth: () => ({ isAuthenticated: true, isLoading: false, user }),
  };
});

const mockConfigs: Record<string, unknown> = {
  payment: {
    enabled: true,
    cardPayment: true,
    connectStatus: 'active',
    webhookLive: true,
    connectedAccounts: [{ id: 'acct_test', name: 'Test village' }],
    defaultConnectedAccountId: 'acct_test',
    connectedAccountId: 'acct_test',
  },
  'accounting-entities': { enabled: true, elements: [] },
  credit: { enabled: true, creditPricePerUnit: 10 },
  subscriptions: {
    enabled: true,
    elements: [
      {
        slug: 'member',
        title: 'Member',
        price: 10,
        priceId: 'price_1',
        available: true,
        billingPeriod: 'month',
        monthlyCredits: 0,
      },
    ],
  },
};
jest.mock('../utils/cachedConfig.helpers', () => ({
  ...jest.requireActual('../utils/cachedConfig.helpers'),
  getCachedConfig: (slug: string) => mockConfigs[slug] ?? null,
}));

jest.mock('../utils/donationSessionStorage', () => ({
  readDonationSession: () => ({
    kind: 'card',
    amount: 20,
    result: { saleId: 'sale_1', clientSecret: 'secret_1' },
  }),
}));

const STAY_ID = '64b000000000000000000001';

const stay = {
  _id: STAY_ID,
  status: 'confirmed',
  createdBy: 'user_1',
  start: '2099-03-01T15:00:00.000Z',
  end: '2099-03-04T11:00:00.000Z',
  duration: 3,
  adults: 1,
  priceLock: {
    total: { val: 80, cur: 'EUR' },
    lines: {
      accommodation: { val: 80, cur: 'EUR' },
      utility: { val: 0, cur: 'EUR' },
      food: { val: 0, cur: 'EUR' },
      event: { val: 0, cur: 'EUR' },
    },
    vat: { val: 0, cur: 'EUR' },
    appliedCredits: { val: 0, cur: 'credits' },
    appliedTokens: { val: 0, cur: 'TDF' },
  },
  fiatTarget: { val: 80, cur: 'EUR' },
  paymentDelta: { fiat: { val: 80, cur: 'EUR' } },
};

const event = {
  _id: 'event_1',
  name: 'Gathering',
  slug: 'gathering',
  paid: true,
  virtual: true,
  start: '2099-03-01T10:00:00.000Z',
  end: '2099-03-01T12:00:00.000Z',
  ticketOptions: [{ name: 'Standard', price: 20, currency: 'EUR' }],
};

const page = (Page: unknown, props: Record<string, unknown> = {}) => {
  const Component = Page as ComponentType<Record<string, unknown>>;
  return <Component {...props} />;
};
const stayProps = {
  bookingSettings: { enabled: true },
  generalConfig: null,
  volunteerConfig: null,
  foodOptions: [],
};

const checkouts: [string, () => ReactElement, Record<string, string>][] = [
  [
    'event ticket',
    () => page(EventTicketModal, { event, closeModal: jest.fn() }),
    {},
  ],
  [
    'product',
    () =>
      page(ProductCheckout, {
        productType: 'lesson',
        productId: 'lesson_1',
        total: { val: 20, cur: CloserCurrencies.EUR },
      }),
    {},
  ],
  ['credits', () => page(CreditsCheckoutPage), { amount: '5' }],
  ['donation', () => page(DonateCardPage), { saleId: 'sale_1' }],
  ['stay payment', () => page(StayPaymentPage, stayProps), { slug: STAY_ID }],
  ['stay checkout', () => page(StayCheckoutPage, stayProps), { slug: STAY_ID }],
  [
    'subscription',
    () => page(SubscriptionsCheckoutPage),
    { priceId: 'price_1' },
  ],
];

const openAt = (query: Record<string, string>) =>
  jest.mocked(useRouter).mockReturnValue({
    query,
    isReady: true,
    asPath: '/',
    pathname: '/',
    push: jest.fn(),
    replace: jest.fn(),
  } as never);

const stripeScript = () =>
  document.querySelector('script[src^="https://js.stripe.com"]');

const failStripeScript = async () => {
  await waitFor(() => expect(stripeScript()).not.toBeNull());
  fireEvent.error(stripeScript()!);
};

describe('checkout when Stripe.js does not load', () => {
  const env = process.env;
  beforeEach(() => {
    process.env = {
      ...env,
      NEXT_PUBLIC_PLATFORM_STRIPE_PUB_KEY: 'pk_test',
      NEXT_PUBLIC_FEATURE_CARROTS: 'true',
    };
    trpcMock.metric.log.mutate.mockResolvedValue(undefined);
    trpcMock.stay.get.query.mockResolvedValue(stay);
    trpcMock.ticket.availability.query.mockResolvedValue({
      ticketOptions: [{ ...event.ticketOptions[0], available: 5 }],
    });
    trpcMock.ticket.quote.mutate.mockResolvedValue({
      total: { val: 20, cur: 'EUR' },
    });
  });
  afterEach(() => {
    process.env = env;
  });

  it.each(checkouts)(
    '%s: says so, and a retry fetches it again',
    async (name, checkout, query) => {
      openAt(query);
      renderWithNextIntl(<WalletProvider>{checkout()}</WalletProvider>);
      if (name === 'event ticket') {
        const next = await screen.findByRole('button', { name: /continue/i });
        await waitFor(() => expect(next).toBeEnabled());
        fireEvent.click(next);
      }

      await failStripeScript();
      expect(
        await screen.findByText(/The card form could not load/),
      ).toBeInTheDocument();
      expect(stripeScript()).toBeNull();

      fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
      await failStripeScript();
      expect(
        await screen.findByText(/The card form could not load/),
      ).toBeInTheDocument();
    },
  );

  it('subscription: cannot be submitted without a card form', async () => {
    openAt({ priceId: 'price_1' });
    renderWithNextIntl(<SubscriptionsCheckoutPage />);
    for (const box of await screen.findAllByRole('checkbox')) {
      fireEvent.click(box);
    }

    expect(
      screen.getByRole('button', { name: /pay|subscribe/i }),
    ).toBeDisabled();
  });
});
