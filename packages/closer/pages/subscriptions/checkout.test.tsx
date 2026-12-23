import { useRouter } from 'next/router';

import type { ReactNode } from 'react';

import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { trpcMock } from '../../test/trpcMock';
import { renderWithNextIntl } from '../../test/utils';
import CheckoutPage from './checkout';

jest.mock('../../utils/trpc', () =>
  require('../../test/trpcMock').mockTrpcModule(),
);

jest.mock('@stripe/stripe-js/pure', () => ({
  loadStripe: jest.fn(() => Promise.resolve(null)),
}));

const mockStripe = {
  createPaymentMethod: async () => ({ paymentMethod: { id: 'pm_test' } }),
};

jest.mock('@stripe/react-stripe-js', () => ({
  Elements: ({ children }: { children: ReactNode }) => <>{children}</>,
  CardElement: () => null,
  useStripe: () => mockStripe,
  useElements: () => ({ getElement: () => ({}) }),
}));

jest.mock('../../components/WalletPayButton', () => ({
  __esModule: true,
  default: () => null,
}));

jest.mock('../../contexts/auth', () => ({
  useAuth: () => ({
    isAuthenticated: true,
    isLoading: false,
    user: { email: 'a@b.co' },
    refetchUser: jest.fn(),
  }),
}));

jest.mock('../../hooks/useIntroOfferEligibility', () => ({
  useIntroOfferEligibility: () => ({ eligibleForIntro: false }),
}));

const mockPlan = {
  title: 'Plan',
  price: 10,
  available: true,
  billingPeriod: 'month',
};
const mockConfigs: Record<string, unknown> = {
  subscriptions: {
    enabled: true,
    elements: [
      { ...mockPlan, slug: 'none', priceId: 'price_none', monthlyCredits: 0 },
      { ...mockPlan, slug: 'two', priceId: 'price_two', monthlyCredits: '2' },
      {
        ...mockPlan,
        slug: 'tiered',
        priceId: 'price_tiered',
        monthlyCredits: 1,
        tiersAvailable: true,
      },
    ],
  },
  payment: {
    enabled: true,
    cardPayment: true,
    connectedAccountId: 'acct_test',
    webhookLive: true,
  },
};

jest.mock('../../utils/cachedConfig.helpers', () => ({
  getCachedConfig: (slug: string) => mockConfigs[slug] ?? null,
  getSavedConfig: (slug: string) => mockConfigs[slug] ?? null,
}));

const create = trpcMock.subscription.create.mutate;
const validate = trpcMock.subscription.validate.mutate;

describe('subscription checkout', () => {
  beforeEach(() => {
    process.env.NEXT_PUBLIC_FEATURE_SUBSCRIPTIONS = 'true';
    trpcMock.metric.log.mutate.mockResolvedValue({});
    create.mockResolvedValue({ status: 'active', subscription: 'sub_test' });
    validate.mockResolvedValue({ status: 'succeeded' });
  });

  it.each([
    ['a plan without credits', { priceId: 'price_none' }, 0],
    ['a plan with credits', { priceId: 'price_two' }, 2],
    [
      'an amount picked on the summary',
      { priceId: 'price_tiered', monthlyCredits: '3' },
      3,
    ],
  ])('subscribes to %s', async (_name, query, monthlyCredits) => {
    (useRouter as jest.Mock).mockReturnValue({
      query,
      pathname: '/subscriptions/checkout',
      asPath: '/subscriptions/checkout',
      isReady: true,
      push: jest.fn(),
      events: { on: jest.fn(), off: jest.fn(), emit: jest.fn() },
    });
    renderWithNextIntl(<CheckoutPage />);

    for (const box of screen.getAllByRole('checkbox'))
      await userEvent.click(box);
    await userEvent.click(screen.getByRole('button', { name: /pay/i }));

    await waitFor(() =>
      expect(validate).toHaveBeenCalledWith(
        expect.objectContaining({ monthlyCredits }),
      ),
    );
    expect(create).toHaveBeenCalledWith(
      expect.objectContaining({ priceId: query.priceId, monthlyCredits }),
    );
  });
});
