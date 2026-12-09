import React from 'react';

import { render, screen, within } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';

import { PlatformProvider, usePlatform } from '../contexts/platform';
import messagesBase from '../locales/base-en.json';
import FinancedApplicationDetailPage from '../pages/dashboard/sales/financed/[applicationId]';
import { loadFinanceApplications } from '../utils/financeApplications';
import { trpcMock } from './trpcMock';

jest.mock('../utils/trpc', () => require('./trpcMock').mockTrpcModule());

jest.mock('next/router', () => ({
  useRouter: () => ({
    query: { applicationId: 'plan-1' },
    locale: 'en',
    push: jest.fn(),
  }),
}));

jest.mock('../components/Dashboard/AdminLayout', () => ({
  __esModule: true,
  default: ({ children }: { children: React.ReactNode }) => (
    <div>{children}</div>
  ),
}));

jest.mock('../contexts/auth', () => ({
  useAuth: () => ({ user: { _id: 'admin-1', roles: ['admin'] } }),
}));

jest.mock('../hooks/useRBAC', () => ({
  __esModule: true,
  default: () => ({ hasAccess: () => true }),
}));

jest.mock('../utils/cachedConfig.helpers', () => ({
  getCachedConfig: jest.fn(() => null),
}));

const getPlan = trpcMock.financeApplication.get.query;

const charge = (fields: Record<string, unknown>) => ({
  type: 'financedTokenInstallment',
  meta: {},
  ...fields,
});

const plan = {
  _id: 'plan-1',
  userId: 'member-1',
  status: 'paid',
  created: '2026-10-01T00:00:00.000Z',
  updated: '2026-11-20T00:00:00.000Z',
  totalToPayInFiat: 2554.6,
  downPaymentAmount: 255.46,
  monthlyPaymentAmount: 63.86,
  durationInMonths: 36,
  tokensToFinance: 10,
  pricingContext: { totalRepayable: 2554.6 },
  paymentsScheduled: {
    '2026-11': {
      status: 'paid',
      amountDue: 63.86,
      amountPaid: 63.86,
      paymentDate: '2026-11-01T12:00:00.000Z',
    },
    '2026-12': {
      status: 'pending',
      amountDue: 63.86,
      amountPaid: 0,
      paymentDate: '2026-12-01T12:00:00.000Z',
    },
    '2027-01': {
      status: 'pending',
      amountDue: 63.86,
      amountPaid: 0,
      paymentDate: '2027-01-01T12:00:00.000Z',
    },
  },
  charges: [
    charge({
      _id: 'c1',
      id: 'c1',
      type: 'financedTokenDeposit',
      method: 'monerium',
      status: 'paid',
      // Old Monerium charges store the value as text.
      amount: { total: { val: '255.46', cur: 'EUR' } },
      date: '2026-10-02T12:00:00.000Z',
    }),
    charge({
      _id: 'c2',
      id: 'c2',
      method: 'manual',
      status: 'paid',
      amount: { total: { val: 93.86, cur: 'EUR' } },
      date: '2026-11-03T00:00:00.000Z',
      meta: {
        proofOfPaymentUrl: 'https://cdn.test/file/p.pdf',
        paymentMethod: 'bank-transfer',
      },
    }),
    charge({
      _id: 'c3',
      id: 'c3',
      method: 'manual',
      status: 'refunded',
      amount: { total: { val: 40, cur: 'EUR' } },
      date: '2026-11-20T00:00:00.000Z',
    }),
  ],
  totalPaid: 349.32,
  outstandingDownPayment: 0,
  nextAmountDue: 33.86,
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
        <FinancedApplicationDetailPage />
      </PlatformProvider>
    </NextIntlClientProvider>,
  );

const repaidLine = () =>
  screen.getByText('Repaid', { selector: 'p' }).parentElement as HTMLElement;

const tableRows = (heading: string) => {
  const table = screen
    .getByRole('heading', { name: heading })
    .parentElement?.querySelector('table') as HTMLElement;
  return within(table).getAllByRole('row').slice(1);
};

const chargeRows = () => tableRows('Charge history');

const nextDue = () =>
  screen.getByText(/payment due$/, { selector: 'p.card-feature' })
    .parentElement as HTMLElement;

describe('financed sale detail page', () => {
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

  it('reads the plan detail even when the list just cached the plan', async () => {
    trpcMock.financeApplication.list.query.mockResolvedValue([
      {
        ...plan,
        charges: ['c1', 'c2', 'c3'],
        totalPaid: undefined,
        outstandingDownPayment: undefined,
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
            <FinancedApplicationDetailPage />
          </AfterListLoad>
        </PlatformProvider>
      </NextIntlClientProvider>,
    );

    expect(await screen.findByText('€349.32')).toBeInTheDocument();
    expect(getPlan).toHaveBeenCalledWith({ id: 'plan-1' });
    expect(screen.getByLabelText('Amount')).toHaveValue(33.86);
  });

  it('shows repaid from the API total and each charge as returned', async () => {
    getPlan.mockResolvedValue(plan);
    renderPage();

    expect(await screen.findByText('€349.32')).toBeInTheDocument();
    expect(repaidLine()).toHaveTextContent('€349.32 / €2,554.60');
    expect(screen.getByRole('progressbar')).toHaveAttribute(
      'aria-valuenow',
      '14',
    );

    const [deposit, manual, refunded] = chargeRows();
    expect(deposit).toHaveTextContent('Oct 2, 2026');
    expect(deposit).toHaveTextContent('monerium');
    expect(deposit).toHaveTextContent('€255.46');
    expect(manual).toHaveTextContent('Bank transfer');
    expect(within(manual).getByRole('link', { name: 'View' })).toHaveAttribute(
      'href',
      'https://cdn.test/file/p.pdf',
    );
    expect(refunded).toHaveTextContent('Recorded manually');
    expect(refunded).toHaveTextContent('Refunded');
    expect(refunded).not.toHaveTextContent('Paid');
    expect(refunded).toHaveTextContent('€40.00');
  });

  it('shows the first month not fully paid as next payment due', async () => {
    getPlan.mockResolvedValue(plan);
    renderPage();

    const due = (await screen.findByText('Next payment due'))
      .parentElement as HTMLElement;
    expect(due).toHaveTextContent('Dec 1, 2026');
    expect(due).toHaveTextContent('€33.86');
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
    getPlan.mockResolvedValue(plan);
    renderPage();

    await screen.findByText('€349.32');
    expect(nextDue()).toHaveTextContent('Dec 1, 2026Overdue');
    const [november, december, january] = tableRows('Payment schedule');
    expect(november).toHaveTextContent('Paid');
    expect(december).toHaveTextContent('Overdue');
    expect(january).toHaveTextContent('Pending');
    expect(within(january).getByText('Pending')).not.toHaveClass(
      'text-secondary-foreground',
    );
  });

  it('shows no overdue mark while the open month is not yet due', async () => {
    jest.setSystemTime(new Date('2026-11-20T12:00:00Z'));
    getPlan.mockResolvedValue(plan);
    renderPage();

    await screen.findByText('€349.32');
    expect(nextDue()).not.toHaveTextContent('Overdue');
    expect(screen.queryByText('Overdue')).not.toBeInTheDocument();
  });

  it('shows the down payment due on a new plan without a month date', async () => {
    getPlan.mockResolvedValue({
      ...plan,
      status: 'pending-payment',
      paymentsScheduled: {
        '2027-01': {
          status: 'pending',
          amountDue: 63.86,
          amountPaid: 0,
          paymentDate: '2027-01-01T12:00:00.000Z',
        },
      },
      charges: [],
      totalPaid: 0,
      outstandingDownPayment: 255.46,
      nextAmountDue: 255.46,
    });
    renderPage();

    await screen.findByText('Charge history');
    expect(nextDue().textContent).toBe('Down payment due€255.46');
    expect(screen.queryByText('Next payment due')).not.toBeInTheDocument();
  });

  it('explains why no tokens have accrued yet', async () => {
    getPlan.mockResolvedValue(plan);
    renderPage();

    expect(
      await screen.findByText(
        'Tokens accrue as monthly payments come in; the down payment does not add to them.',
      ),
    ).toBeInTheDocument();
  });

  it('drops the accrual note on a cancelled plan', async () => {
    getPlan.mockResolvedValue({ ...plan, status: 'cancelled' });
    renderPage();

    await screen.findByText('€349.32');
    expect(
      screen.queryByText(/Tokens accrue as monthly/),
    ).not.toBeInTheDocument();
  });

  it('drops the accrual note once tokens have accrued', async () => {
    getPlan.mockResolvedValue({ ...plan, tokensAccrued: 0.28 });
    renderPage();

    await screen.findByText('€349.32');
    expect(
      screen.queryByText(/Tokens accrue as monthly/),
    ).not.toBeInTheDocument();
  });

  it('shows the contract total as repayable when the plan stored none', async () => {
    getPlan.mockResolvedValue({ ...plan, pricingContext: {} });
    renderPage();

    expect(await screen.findByText('€349.32')).toBeInTheDocument();
    expect(repaidLine()).toHaveTextContent('€349.32 / €2,554.60');
  });

  it('suggests the amount due next in the payment form', async () => {
    getPlan.mockResolvedValue(plan);
    renderPage();

    expect(await screen.findByLabelText('Amount')).toHaveValue(33.86);
  });

  it('shows placeholders, not zeroes, when the API sends no paid figures', async () => {
    getPlan.mockResolvedValue({
      ...plan,
      charges: ['c1', 'c2'],
      totalPaid: undefined,
      outstandingDownPayment: undefined,
      nextAmountDue: undefined,
    });
    renderPage();

    await screen.findByText('Charge history');
    expect(repaidLine()).toHaveTextContent('- / €2,554.60');
    expect(
      (screen.getByText('Next payment due').parentElement as HTMLElement)
        .textContent,
    ).toContain('€63.86');
    expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();
    for (const row of chargeRows()) {
      expect(row).not.toHaveTextContent('€');
    }
    expect(
      (screen.getByText('Tokens due by payments').parentElement as HTMLElement)
        .textContent,
    ).toBe('Tokens due by payments-');
    expect(screen.getByLabelText('Amount')).toHaveValue(null);
  });
});
