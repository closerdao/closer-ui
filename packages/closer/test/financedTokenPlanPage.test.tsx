import React from 'react';

import { render, screen } from '@testing-library/react';
import { TRPCClientError } from '@trpc/client';
import { NextIntlClientProvider } from 'next-intl';

import { PlatformProvider } from '../contexts/platform';
import messagesBase from '../locales/base-en.json';
import FinancedTokenApplicationPage from '../pages/token/financed/[applicationId]';
import { calledProcedures, trpcMock } from './trpcMock';

jest.mock('../utils/trpc', () => require('./trpcMock').mockTrpcModule());

jest.mock('next/router', () => ({
  useRouter: () => ({
    query: { applicationId: 'plan-1' },
    isReady: true,
    asPath: '/token/financed/plan-1',
    push: jest.fn(),
  }),
}));

jest.mock('../contexts/auth', () => ({
  useAuth: () => ({ user: { _id: 'member-1', roles: [] }, isLoading: false }),
}));

jest.mock('../hooks/useConfig', () => ({ useConfig: () => ({}) }));

jest.mock('../utils/cachedConfig.helpers', () => ({
  getCachedConfig: jest.fn(() => null),
}));

jest.mock('../components/Wallet', () => ({
  __esModule: true,
  default: () => null,
}));

jest.mock('../utils/charges', () => ({
  listCharges: jest.fn(async () => ({ data: { results: [] } })),
}));

const getPlan = trpcMock.financeApplication.get.query;

const plan = {
  _id: 'plan-1',
  userId: 'member-1',
  status: 'paid',
  totalToPayInFiat: 2554.6,
  downPaymentAmount: 255.46,
  monthlyPaymentAmount: 63.86,
  durationInMonths: 36,
  tokensToFinance: 10,
  pricingContext: { totalRepayable: 2554.6 },
  paymentsScheduled: {
    '2026-12': {
      status: 'pending',
      amountDue: 63.86,
      amountPaid: 0,
      paymentDate: '2026-12-01T12:00:00.000Z',
    },
  },
  charges: [
    {
      _id: 'c1',
      status: 'paid',
      method: 'monerium',
      amount: { total: { val: '255.46', cur: 'EUR' } },
    },
  ],
  totalPaid: 349.32,
  nextAmountDue: 255.46,
};

const renderPage = () =>
  render(
    <NextIntlClientProvider
      locale="en"
      messages={messagesBase}
      timeZone="Europe/Lisbon"
    >
      <PlatformProvider>
        <FinancedTokenApplicationPage />
      </PlatformProvider>
    </NextIntlClientProvider>,
  );

const citizenship = process.env.NEXT_PUBLIC_FEATURE_CITIZENSHIP;
beforeAll(() => {
  process.env.NEXT_PUBLIC_FEATURE_CITIZENSHIP = 'true';
});
afterAll(() => {
  process.env.NEXT_PUBLIC_FEATURE_CITIZENSHIP = citizenship;
});

describe('member financed plan page', () => {
  it('reads the plan through financeApplication.get and shows its paid total', async () => {
    getPlan.mockResolvedValue(plan);
    renderPage();

    expect(await screen.findByText('€349.32')).toBeInTheDocument();
    expect(
      (screen.getByText('Next payment due').parentElement as HTMLElement)
        .textContent,
    ).toContain('€255.46');
    expect(getPlan).toHaveBeenCalledWith({ id: 'plan-1' });
    expect(calledProcedures()).not.toContain(
      'trpc.financeApplication.list.query',
    );
  });

  it('shows not found when the server answers not found', async () => {
    getPlan.mockRejectedValue(
      Object.assign(new TRPCClientError('Finance application not found'), {
        data: { code: 'NOT_FOUND', httpStatus: 404 },
      }),
    );
    renderPage();

    expect(
      await screen.findByText('Finance application not found.'),
    ).toBeInTheDocument();
    expect(screen.queryByText('€349.32')).not.toBeInTheDocument();
  });
});
