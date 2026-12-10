import React from 'react';

import { fireEvent, render, screen } from '@testing-library/react';
import { TRPCClientError } from '@trpc/client';
import { NextIntlClientProvider } from 'next-intl';

import { PlatformProvider, usePlatform } from '../contexts/platform';
import messagesBase from '../locales/base-en.json';
import FinancedTokenApplicationPage from '../pages/token/financed/[applicationId]';
import { listCharges } from '../utils/charges';
import { loadFinanceApplications } from '../utils/financeApplications';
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

jest.mock('../hooks/useConfig', () => ({
  useConfig: () => ({ citizenship: { enabled: true } }),
}));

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

// Loads the plan list first, as the list page does, then shows the page.
const AfterListLoad = ({ children }: { children: React.ReactNode }) => {
  const { platform }: any = usePlatform();
  const [listed, setListed] = React.useState(false);
  React.useEffect(() => {
    loadFinanceApplications(platform, { limit: 20 }).then(() =>
      setListed(true),
    );
  }, []);
  return listed ? <>{children}</> : null;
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

const nextDue = () =>
  screen.getByText(/payment due$/, { selector: 'p.card-feature' })
    .parentElement as HTMLElement;

const scheduleRow = (month: string) =>
  screen.getByText(month).parentElement?.parentElement as HTMLElement;

describe('member financed plan page', () => {
  beforeEach(() => {
    // Only the clock is fixed; the page's requests settle on real timers.
    jest.useFakeTimers({
      now: new Date('2026-12-09T12:00:00Z'),
      doNotFake: [
        'nextTick',
        'setImmediate',
        'setTimeout',
        'clearTimeout',
        'setInterval',
        'clearInterval',
        'queueMicrotask',
      ],
    });
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('labels a plan whose down payment is in as deposit paid', async () => {
    getPlan.mockResolvedValue(plan);
    renderPage();

    await screen.findByText('€349.32');
    expect(
      (
        screen.getByText('Status', { selector: 'p' })
          .parentElement as HTMLElement
      ).textContent,
    ).toBe('StatusDeposit paid');
  });

  it('marks the first open month past its date as overdue', async () => {
    getPlan.mockResolvedValue({
      ...plan,
      paymentsScheduled: {
        ...plan.paymentsScheduled,
        '2027-01': {
          status: 'pending',
          amountDue: 63.86,
          amountPaid: 0,
          paymentDate: '2027-01-01T12:00:00.000Z',
        },
      },
      nextAmountDue: 63.86,
    });
    renderPage();

    await screen.findByText('€349.32');
    expect(nextDue()).toHaveTextContent('Dec 1, 2026Overdue');
    expect(scheduleRow('2026-12')).toHaveTextContent('Overdue');
    expect(scheduleRow('2027-01')).toHaveTextContent('Pending');
    expect(screen.getByText('Pending')).not.toHaveClass(
      'text-secondary-foreground',
    );
  });

  it('shows the down payment due on a new plan without a month date', async () => {
    getPlan.mockResolvedValue({
      ...plan,
      status: 'pending-payment',
      charges: [],
      totalPaid: 0,
      outstandingDownPayment: 255.46,
      nextAmountDue: 255.46,
    });
    renderPage();

    await screen.findByText('Down payment due');
    expect(nextDue().textContent).toBe('Down payment due€255.46');
    expect(screen.queryByText('Next payment due')).not.toBeInTheDocument();
  });

  it('labels a payment an admin recorded instead of its raw method', async () => {
    (listCharges as jest.Mock).mockResolvedValueOnce({
      data: {
        results: [
          {
            _id: 'c2',
            method: 'manual',
            status: 'paid',
            amount: { total: { val: 63.86, cur: 'EUR' } },
            date: '2026-12-02T12:00:00.000Z',
          },
        ],
      },
    });
    getPlan.mockResolvedValue(plan);
    renderPage();

    expect(await screen.findByText('Recorded manually')).toBeInTheDocument();
    expect(screen.queryByText('manual')).not.toBeInTheDocument();
  });

  it('explains why no tokens have accrued yet', async () => {
    getPlan.mockResolvedValue(plan);
    renderPage();

    fireEvent.click(await screen.findByText('Contract details'));
    expect(
      screen.getByText(
        'Tokens accrue as monthly payments come in; the down payment does not add to them.',
      ),
    ).toBeInTheDocument();
  });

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

  it('reads the plan detail even when the list just cached the plan', async () => {
    trpcMock.financeApplication.list.query.mockResolvedValue([
      {
        ...plan,
        charges: ['c1'],
        totalPaid: undefined,
        nextAmountDue: undefined,
      },
    ]);
    getPlan.mockResolvedValue(plan);
    render(
      <NextIntlClientProvider
        locale="en"
        messages={messagesBase}
        timeZone="Europe/Lisbon"
      >
        <PlatformProvider>
          <AfterListLoad>
            <FinancedTokenApplicationPage />
          </AfterListLoad>
        </PlatformProvider>
      </NextIntlClientProvider>,
    );

    expect(await screen.findByText('€349.32')).toBeInTheDocument();
    expect(getPlan).toHaveBeenCalledWith({ id: 'plan-1' });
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
