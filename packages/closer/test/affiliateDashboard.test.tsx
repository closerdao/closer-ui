import React from 'react';

import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { useAuth } from '../contexts/auth';
import { usePlatform } from '../contexts/platform';
import AffiliateDashboardPage from '../pages/dashboard/affiliate';
import { renderWithNextIntl } from './utils';

jest.mock('../components/Dashboard/AdminLayout', () => ({
  __esModule: true,
  default: ({ children }: { children: React.ReactNode }) => (
    <div>{children}</div>
  ),
}));

jest.mock('../contexts/auth', () => ({
  useAuth: jest.fn(),
}));

jest.mock('../contexts/platform', () => ({
  usePlatform: jest.fn(),
}));

jest.mock('../utils/cachedConfig.helpers', () => ({
  getCachedConfig: jest.fn(() => ({ enabled: true })),
}));

jest.mock('../utils/trpc', () => ({
  ...jest.requireActual('../utils/trpc'),
  trpc: {
    affiliate: {
      approve: { mutate: jest.fn() },
      remove: { mutate: jest.fn() },
    },
    charge: { affiliate: { query: jest.fn() } },
    metricDashboard: { count: { query: jest.fn(() => Promise.resolve(0)) } },
  },
}));

const { trpc } = jest.requireMock('../utils/trpc') as {
  trpc: {
    affiliate: {
      approve: { mutate: jest.Mock };
      remove: { mutate: jest.Mock };
    };
    charge: { affiliate: { query: jest.Mock } };
  };
};

const applicants = [
  {
    _id: 'user-pending',
    screenname: 'Ada Lovelace',
    email: 'ada@example.com',
    slug: 'ada',
    roles: ['member'],
    affiliateApplication: {
      reason: 'I run a regenerative travel newsletter',
      audienceSize: '12000 readers',
      status: 'pending',
      appliedAt: '2026-08-01T10:00:00.000Z',
    },
  },
];

const affiliateData = [
  {
    _id: 'affiliate-row-1',
    totalRevenue: 500,
    user: {
      _id: 'user-affiliate',
      screenname: 'Grace Hopper',
      email: 'grace@example.com',
      slug: 'grace',
    },
    data: [
      {
        _id: 'charge-1',
        type: 'subscription',
        amount: { total: { val: 100 } },
        affiliateRevenue: { val: 10 },
        created: '2026-07-01T10:00:00.000Z',
      },
    ],
  },
];

const makePlatform = () => ({
  user: {
    get: jest.fn().mockResolvedValue({ results: { toJS: () => applicants } }),
    getCount: jest.fn().mockResolvedValue({ results: 1 }),
    findCount: jest.fn(() => 1),
    patch: jest.fn().mockResolvedValue({}),
  },
  metric: {
    getCount: jest.fn().mockResolvedValue({ results: 0 }),
    findCount: jest.fn(() => 0),
    setCount: jest.fn(),
  },
});

describe('AffiliateDashboardPage', () => {
  let platform: ReturnType<typeof makePlatform>;
  const federationFlag = process.env.NEXT_PUBLIC_FEATURE_FEDERATION;

  afterEach(() => {
    process.env.NEXT_PUBLIC_FEATURE_FEDERATION = federationFlag;
  });

  beforeEach(() => {
    delete process.env.NEXT_PUBLIC_FEATURE_FEDERATION;
    jest.clearAllMocks();
    platform = makePlatform();
    (useAuth as jest.Mock).mockReturnValue({
      user: { _id: 'admin-1', roles: ['admin'] },
    });
    (usePlatform as jest.Mock).mockReturnValue({ platform });
    trpc.charge.affiliate.query.mockResolvedValue({
      affiliateData,
      payoutData: [],
    });
    trpc.affiliate.approve.mutate.mockResolvedValue({});
    trpc.affiliate.remove.mutate.mockResolvedValue({});
  });

  it('lists pending applications above the affiliate table', async () => {
    renderWithNextIntl(<AffiliateDashboardPage />);

    expect(await screen.findByText('Ada Lovelace')).toBeInTheDocument();
    expect(
      screen.getByText('I run a regenerative travel newsletter'),
    ).toBeInTheDocument();
    // Extra application fields are rendered without needing a translation each.
    expect(screen.getByText('Audience size:')).toBeInTheDocument();

    expect(platform.user.get).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { 'affiliateApplication.status': 'pending' },
      }),
      expect.objectContaining({ force: true }),
    );
  });

  it('approves an applicant through the affiliates endpoint', async () => {
    renderWithNextIntl(<AffiliateDashboardPage />);

    const approve = await screen.findByRole('button', { name: /approve/i });
    await userEvent.click(approve);

    expect(trpc.affiliate.approve.mutate).toHaveBeenCalledWith({
      userId: 'user-pending',
    });
    expect(platform.user.patch).not.toHaveBeenCalled();
    await waitFor(() =>
      expect(screen.queryByText('Ada Lovelace')).not.toBeInTheDocument(),
    );
  });

  it('grants the ambassador role on approval when federation is enabled', async () => {
    process.env.NEXT_PUBLIC_FEATURE_FEDERATION = 'true';
    renderWithNextIntl(<AffiliateDashboardPage />);

    const approve = await screen.findByRole('button', { name: /approve/i });
    await userEvent.click(approve);

    await waitFor(() =>
      expect(platform.user.patch).toHaveBeenCalledWith(
        'user-pending',
        { roles: ['member', 'ambassador'] },
        expect.anything(),
      ),
    );
    await waitFor(() =>
      expect(screen.queryByText('Ada Lovelace')).not.toBeInTheDocument(),
    );
  });

  it('reveals the row actions only once the details dropdown is open', async () => {
    renderWithNextIntl(<AffiliateDashboardPage />);

    expect(await screen.findByText('Grace Hopper')).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: /remove affiliate/i }),
    ).not.toBeInTheDocument();

    const toggle = screen.getByRole('button', { name: /details/i });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await userEvent.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'true');

    expect(screen.getByText('View profile')).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: /remove affiliate/i }),
    ).toBeInTheDocument();
  });

  it('removes an affiliate after the confirmation is accepted', async () => {
    renderWithNextIntl(<AffiliateDashboardPage />);

    await userEvent.click(
      await screen.findByRole('button', { name: /details/i }),
    );
    await userEvent.click(
      screen.getByRole('button', { name: /remove affiliate/i }),
    );

    expect(
      screen.getByText(/Remove Grace Hopper from the affiliate program\?/),
    ).toBeInTheDocument();
    expect(trpc.affiliate.remove.mutate).not.toHaveBeenCalled();

    const confirm = screen
      .getAllByRole('button', { name: /remove affiliate/i })
      .at(-1) as HTMLElement;
    await userEvent.click(confirm);

    await waitFor(() =>
      expect(trpc.affiliate.remove.mutate).toHaveBeenCalledWith({
        userId: 'user-affiliate',
      }),
    );
  });
});
