import { useRouter } from 'next/router';

import React from 'react';

import { fireEvent, screen, waitFor, within } from '@testing-library/react';

import { useAuth } from '../contexts/auth';
import useRBAC from '../hooks/useRBAC';
import CitizensFunnelPage from '../pages/dashboard/citizens/[tab]';
import { fetchCitizenNights } from '../utils/bookings';
import { calledProcedures, trpcMock } from './trpcMock';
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

jest.mock('../hooks/useRBAC', () => ({
  __esModule: true,
  default: jest.fn(),
}));

jest.mock('../hooks/useConfig', () => ({
  useConfig: jest.fn(() => ({
    platformName: 'Test Land',
    citizenship: { enabled: true },
  })),
}));

/**
 * The real `getCachedConfig` rebuilds and returns a fresh object on every call.
 * Mirroring that here is the point of these tests: reading it straight into
 * render used to give `load()` a new identity every pass, so its effect
 * re-fired forever.
 */
jest.mock('../utils/cachedConfig.helpers', () => ({
  getCachedConfig: jest.fn((slug: string) =>
    slug === 'citizenship'
      ? { enabled: true, tokensRequired: 30, minVouchingStayDuration: 14 }
      : { platformName: 'Test Land' },
  ),
}));

jest.mock('../utils/bookings', () => {
  const actual = jest.requireActual('../utils/bookings');
  return {
    ...actual,
    fetchCitizenNights: jest.fn(actual.fetchCitizenNights),
  };
});
jest.mock('../utils/trpc', () => require('./trpcMock').mockTrpcModule());

const mockedCitizenNights = trpcMock.booking.citizenNights.query;
const funnel = trpcMock.citizenship.funnel.query;

const setTab = (tab: string) => {
  (useRouter as unknown as jest.Mock).mockReturnValue({
    query: { tab },
    pathname: '/dashboard/citizens/[tab]',
    asPath: `/dashboard/citizens/${tab}`,
    push: jest.fn(),
    replace: jest.fn(),
    prefetch: jest.fn(),
    events: { on: jest.fn(), off: jest.fn(), emit: jest.fn() },
  });
};

const row = (fields: Record<string, unknown>) => ({
  photo: null,
  created: '2026-01-01T00:00:00.000Z',
  lastActive: null,
  subscriptionPlan: null,
  citizenshipAppliedAt: null,
  citizenshipStatus: null,
  citizenshipWhy: null,
  citizenshipDate: null,
  citizenshipTokensToFinance: null,
  citizenshipTotalToPayInFiat: null,
  tokenBalance: 0,
  presenceBalance: 0,
  sweatBalance: 0,
  totalNights: 0,
  vouchCount: 0,
  financedTokens: 0,
  hasDelinquentFinancePlan: false,
  ...fields,
});

const ada = row({
  userId: 'user-1',
  screenname: 'Ada Lovelace',
  lastActive: '2026-08-29T10:00:00.000Z',
  subscriptionPlan: 'wanderer',
  tokenBalance: 30,
  presenceBalance: 41,
  sweatBalance: 6,
  totalNights: 20,
  vouchCount: 3,
  citizenshipWhy: 'I live here',
  citizenshipAppliedAt: '2026-01-01',
  citizenshipStatus: 'pending-payment',
  citizenshipTokensToFinance: 20,
  citizenshipTotalToPayInFiat: 1500,
});
// What an admin or curator gets on top; space-hosts and team do not.
const adaContact = {
  email: 'ada@example.com',
  walletAddress: '0x1111111111111111111111111111111111111111',
  kycPassed: true,
};
const grace = row({
  userId: 'user-2',
  screenname: 'Grace Hopper',
  totalNights: 2,
  financedTokens: 12,
  hasDelinquentFinancePlan: true,
  citizenshipAppliedAt: '2026-02-01',
});

const citizens = [
  row({ userId: 'citizen-1', screenname: 'Alan Turing', tokenBalance: 30 }),
  row({
    userId: 'citizen-2',
    screenname: 'Katherine Johnson',
    tokenBalance: 30,
  }),
];

/** Both citizens voted recently, so presence is the only variable under test. */
const recentProposal = {
  votes: {
    yes: [
      { userId: 'citizen-1', votedAt: new Date().toISOString() },
      { userId: 'citizen-2', votedAt: new Date().toISOString() },
    ],
    no: [],
    abstain: [],
  },
};

const candidates = [
  // 7 of 14 nights, no tokens -> 30% ready, under the old 60% cutoff.
  row({ userId: 'cand-1', screenname: 'Barely Ready', totalNights: 7 }),
  row({
    userId: 'cand-2',
    screenname: 'Nearly There',
    tokenBalance: 30,
    totalNights: 14,
  }),
];

const stages = { applied: 0, presence: 1, tokens: 0, vouching: 0, ready: 1 };

// The API answers each tab with the strip's counts and that tab's rows.
const answerFunnel = (applications = [{ ...ada, ...adaContact }, grace]) =>
  funnel.mockImplementation(async ({ tab }: { tab: string }) => ({
    stages,
    citizens: citizens.length,
    rows:
      tab === 'citizens'
        ? citizens
        : tab === 'recommended'
          ? candidates
          : applications,
  }));

const strip = () => screen.getByRole('toolbar', { name: 'Application stages' });

describe('CitizensFunnelPage', () => {
  const citizenshipFlag = process.env.NEXT_PUBLIC_FEATURE_CITIZENSHIP;

  beforeEach(() => {
    process.env.NEXT_PUBLIC_FEATURE_CITIZENSHIP = 'true';
    trpcMock.proposal.list.query.mockResolvedValue([]);
    answerFunnel();
    (useAuth as jest.Mock).mockReturnValue({
      user: { _id: 'me', roles: ['admin'] },
    });
    (useRBAC as jest.Mock).mockReturnValue({ hasAccess: () => true });
  });

  afterEach(() => {
    process.env.NEXT_PUBLIC_FEATURE_CITIZENSHIP = citizenshipFlag;
  });

  it('loads the applications tab exactly once, in one call', async () => {
    setTab('applications');

    renderWithNextIntl(<CitizensFunnelPage />);

    expect(await screen.findByText('Ada Lovelace')).toBeInTheDocument();
    // Let any runaway effect re-fire before counting.
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(funnel).toHaveBeenCalledTimes(1);
    expect(funnel).toHaveBeenCalledWith({
      tab: 'applications',
      minStayDuration: 14,
      tokensRequired: 30,
      page: 1,
      limit: 50,
    });
    expect(calledProcedures()).toEqual(['trpc.citizenship.funnel.query']);
  });

  it('renders stages and rows for an admin, with wallet, KYC and financing', async () => {
    setTab('applications');

    renderWithNextIntl(<CitizensFunnelPage />);

    await screen.findByText('Ada Lovelace');
    expect(
      within(strip()).getByRole('button', { name: /ready/i }).textContent,
    ).toContain('1');
    expect(
      within(strip()).getByRole('button', { name: /citizens/i }).textContent,
    ).toContain(String(citizens.length));
    expect(screen.getByText('Grace Hopper')).toBeInTheDocument();
    expect(screen.getByText('ada@example.com')).toBeInTheDocument();
    expect(screen.getByText('30 $TDF')).toBeInTheDocument();
    expect(screen.getByText('41 $Presence')).toBeInTheDocument();
    expect(screen.getByText('6 $Sweat')).toBeInTheDocument();
    expect(screen.getByText('KYC')).toBeInTheDocument();
    expect(screen.getByText('Wanderer')).toBeInTheDocument();
    expect(screen.getByText('pending-payment')).toBeInTheDocument();
    expect(screen.getByText('20 $TDF')).toBeInTheDocument();
    expect(screen.getByText('€1500')).toBeInTheDocument();
    expect(screen.getByText(/0x1111/)).toBeInTheDocument();
    expect(screen.getByText('+12 financed')).toBeInTheDocument();
    expect(screen.getAllByText('Finance overdue')).toHaveLength(1);
    // Grace has none of it — the pills stay off rather than rendering zeroes.
    expect(screen.queryByText('0 $TDF')).not.toBeInTheDocument();
  });

  it('renders stages and rows for a space-host', async () => {
    setTab('applications');
    (useAuth as jest.Mock).mockReturnValue({
      user: { _id: 'me', roles: ['space-host'] },
    });
    answerFunnel([ada, grace]);

    renderWithNextIntl(<CitizensFunnelPage />);

    expect(await screen.findByText('Ada Lovelace')).toBeInTheDocument();
    expect(screen.getByText('Grace Hopper')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(
      within(strip()).getByRole('button', { name: /ready/i }).textContent,
    ).toContain('1');
    expect(
      within(strip()).getByRole('button', { name: /presence/i }).textContent,
    ).toContain('1');
    expect(screen.getByText('30 $TDF')).toBeInTheDocument();
    expect(screen.queryByText('KYC')).not.toBeInTheDocument();
  });

  it('asks the API for one stage when a strip button is picked', async () => {
    setTab('applications');

    renderWithNextIntl(<CitizensFunnelPage />);

    await screen.findByText('Ada Lovelace');
    fireEvent.click(within(strip()).getByRole('button', { name: /ready/i }));
    await waitFor(() => {
      expect(funnel).toHaveBeenLastCalledWith(
        expect.objectContaining({ tab: 'applications', stage: 'ready' }),
      );
    });
  });

  it('reads window presence in one batched booking query, not one per citizen', async () => {
    setTab('citizens');
    mockedCitizenNights.mockResolvedValue({
      nightsByUser: { 'citizen-1': 35, 'citizen-2': 0 },
      bookings: 2,
    });
    trpcMock.proposal.list.query.mockResolvedValue([recentProposal]);

    renderWithNextIntl(<CitizensFunnelPage />);

    expect(await screen.findByText('Alan Turing')).toBeInTheDocument();
    expect(funnel).toHaveBeenCalledWith(
      expect.objectContaining({ tab: 'citizens', limit: 3000 }),
    );
    await waitFor(() => {
      expect(mockedCitizenNights).toHaveBeenCalledTimes(1);
    });
    // 35 nights clears the 28-night floor; the citizen with none is at risk.
    expect(screen.getByText('Met')).toBeInTheDocument();
    expect(screen.getByText('At risk (1)')).toBeInTheDocument();
  });

  it('ranks every candidate on Recommended, with no readiness cutoff', async () => {
    setTab('recommended');

    renderWithNextIntl(<CitizensFunnelPage />);

    // 30% ready — the old threshold filtered this person out entirely.
    expect(await screen.findByText('Barely Ready')).toBeInTheDocument();
    expect(funnel).toHaveBeenCalledWith(
      expect.objectContaining({ tab: 'recommended', minNights: 7, limit: 50 }),
    );
    expect(screen.getByText('30%')).toBeInTheDocument();
    // Most ready first.
    const names = screen
      .getAllByText(/Nearly There|Barely Ready/)
      .map((el) => el.textContent);
    expect(names).toEqual(['Nearly There', 'Barely Ready']);
  });

  it('keeps the stage strip above Recommended and Config', async () => {
    for (const tab of ['recommended', 'config'] as const) {
      setTab(tab);

      const { unmount } = renderWithNextIntl(<CitizensFunnelPage />);

      await screen.findByRole('toolbar', { name: 'Application stages' });
      // Real counts, not zeroes.
      await waitFor(() => {
        expect(
          within(strip()).getByRole('button', { name: /ready/i }).textContent,
        ).toContain('1');
      });
      expect(
        within(strip()).getByRole('button', { name: /citizens/i }).textContent,
      ).toContain(String(citizens.length));
      unmount();
    }
    // Config shows only the strip, so it asks for the fewest rows.
    expect(funnel).toHaveBeenLastCalledWith(
      expect.objectContaining({ tab: 'applications', limit: 1 }),
    );
  });

  it('surfaces a failed read instead of showing an empty funnel', async () => {
    setTab('applications');
    funnel.mockRejectedValue(new Error('500'));

    renderWithNextIntl(<CitizensFunnelPage />);

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Could not load citizen funnel data.',
    );
  });

  it('treats unreadable booking data as unknown rather than zero nights', async () => {
    setTab('citizens');
    mockedCitizenNights.mockRejectedValue(new Error('401'));
    trpcMock.proposal.list.query.mockResolvedValue([recentProposal]);

    renderWithNextIntl(<CitizensFunnelPage />);

    expect(await screen.findByText('Alan Turing')).toBeInTheDocument();
    expect(screen.getByText('At risk (0)')).toBeInTheDocument();
    expect(
      screen.getAllByText('Presence for this window could not be read.').length,
    ).toBe(2);
  });
  it('keeps the strip when a read after the funnel fails', async () => {
    setTab('citizens');
    (fetchCitizenNights as jest.Mock).mockRejectedValueOnce(new Error('boom'));

    renderWithNextIntl(<CitizensFunnelPage />);

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Could not load citizen funnel data.',
    );
    expect(
      within(strip()).getByRole('button', { name: /ready/i }).textContent,
    ).toContain('1');
    expect(
      within(strip()).getByRole('button', { name: /citizens/i }).textContent,
    ).toContain(String(citizens.length));
  });

  it('pages applications on the server and starts a picked stage on page 1', async () => {
    setTab('applications');
    funnel.mockImplementation(async () => ({
      stages: { ...stages, applied: 60 },
      citizens: citizens.length,
      rows: [ada, grace],
    }));

    renderWithNextIntl(<CitizensFunnelPage />);

    await screen.findByText('Ada Lovelace');
    fireEvent.click(screen.getByRole('link', { name: '2' }));
    await waitFor(() => {
      expect(funnel).toHaveBeenLastCalledWith(
        expect.objectContaining({ tab: 'applications', page: 2 }),
      );
    });
    await screen.findByText('Ada Lovelace');
    fireEvent.click(within(strip()).getByRole('button', { name: /ready/i }));
    await waitFor(() => {
      expect(funnel).toHaveBeenLastCalledWith(
        expect.objectContaining({ stage: 'ready', page: 1 }),
      );
    });
  });

  it("shows the picked stage's rows", async () => {
    setTab('applications');
    funnel.mockImplementation(async ({ stage }: { stage?: string }) => ({
      stages,
      citizens: citizens.length,
      rows: stage === 'presence' ? [grace] : [ada, grace],
    }));

    renderWithNextIntl(<CitizensFunnelPage />);

    await screen.findByText('Ada Lovelace');
    fireEvent.click(within(strip()).getByRole('button', { name: /presence/i }));
    expect(await screen.findByText('Grace Hopper')).toBeInTheDocument();
    expect(screen.queryByText('Ada Lovelace')).not.toBeInTheDocument();
  });

  it('does not reload Citizens when a strip stage is picked there', async () => {
    setTab('citizens');
    mockedCitizenNights.mockResolvedValue({ nightsByUser: {}, bookings: 0 });

    renderWithNextIntl(<CitizensFunnelPage />);

    await screen.findByText('Alan Turing');
    fireEvent.click(within(strip()).getByRole('button', { name: /ready/i }));
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(funnel).toHaveBeenCalledTimes(1);
  });
});
