import { useRouter } from 'next/router';

import React from 'react';

import { screen, waitFor, within } from '@testing-library/react';

import { useAuth } from '../contexts/auth';
import { usePlatform } from '../contexts/platform';
import useRBAC from '../hooks/useRBAC';
import CitizensFunnelPage from '../pages/dashboard/citizens/[tab]';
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

jest.mock('../contexts/platform', () => ({
  usePlatform: jest.fn(),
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

jest.mock('../utils/trpc', () => require('./trpcMock').mockTrpcModule());

const mockedCitizenNights = trpcMock.booking.citizenNights.query;
const citizenTotals = trpcMock.financeApplication.citizenTotals.query;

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

const applicants = [
  {
    _id: 'user-1',
    screenname: 'Ada Lovelace',
    email: 'ada@example.com',
    roles: ['default'],
    lastactive: '2026-08-29T10:00:00.000Z',
    walletAddress: '0x1111111111111111111111111111111111111111',
    kycPassed: true,
    subscription: { plan: 'wanderer' },
    stats: {
      wallet: { tdf: 30, presence: 41, sweat: 6 },
      all_time: { presence: 20 },
    },
    vouched: [{}, {}, {}],
    citizenship: {
      why: 'I live here',
      appliedAt: '2026-01-01',
      status: 'pending-payment',
      tokensToFinance: 20,
      totalToPayInFiat: 1500,
    },
  },
  {
    _id: 'user-2',
    screenname: 'Grace Hopper',
    email: 'grace@example.com',
    roles: ['default'],
    stats: { wallet: { tdf: 0 }, all_time: { presence: 2 } },
    citizenship: { appliedAt: '2026-02-01' },
  },
];

const citizens = [
  {
    _id: 'citizen-1',
    screenname: 'Alan Turing',
    roles: ['member'],
    created: '2026-01-01',
    stats: { wallet: { tdf: 30 } },
  },
  {
    _id: 'citizen-2',
    screenname: 'Katherine Johnson',
    roles: ['citizen'],
    created: '2026-01-01',
    stats: { wallet: { tdf: 30 } },
  },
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

/**
 * The strip loads the applications list on every tab, so the mock answers by
 * which `where` it was handed rather than replaying one list for every call.
 */
const candidates = [
  {
    _id: 'cand-1',
    screenname: 'Barely Ready',
    email: 'barely@example.com',
    roles: ['default'],
    // 7 of 14 nights, no tokens -> 30% ready, under the old 60% cutoff.
    stats: { wallet: { tdf: 0 }, all_time: { presence: 7 } },
  },
  {
    _id: 'cand-2',
    screenname: 'Nearly There',
    email: 'nearly@example.com',
    roles: ['default'],
    stats: { wallet: { tdf: 30 }, all_time: { presence: 14 } },
  },
];

const makePlatform = (
  overrides: {
    applications?: any[];
    citizens?: any[];
    recommended?: any[];
  } = {},
) => ({
  user: {
    get: jest.fn<
      Promise<{ results: { toJS: () => any[] } } | undefined>,
      [any]
    >(async (filter: any) => {
      const where = filter?.where || {};
      if (where.$and) {
        return { results: { toJS: () => overrides.applications ?? [] } };
      }
      if (where.roles?.$in) {
        return { results: { toJS: () => overrides.citizens ?? [] } };
      }
      return { results: { toJS: () => overrides.recommended ?? [] } };
    }),
    getCount: jest.fn().mockResolvedValue({ results: citizens.length }),
  },
});

describe('CitizensFunnelPage', () => {
  const citizenshipFlag = process.env.NEXT_PUBLIC_FEATURE_CITIZENSHIP;

  beforeEach(() => {
    process.env.NEXT_PUBLIC_FEATURE_CITIZENSHIP = 'true';
    trpcMock.proposal.list.query.mockResolvedValue([]);
    citizenTotals.mockResolvedValue({ financedTokens: {}, delinquent: [] });
    mockedCitizenNights.mockReset();
    (useAuth as jest.Mock).mockReturnValue({
      user: { _id: 'me', roles: ['admin'] },
    });
    (useRBAC as jest.Mock).mockReturnValue({ hasAccess: () => true });
  });

  afterEach(() => {
    process.env.NEXT_PUBLIC_FEATURE_CITIZENSHIP = citizenshipFlag;
  });

  it('loads the applications tab exactly once', async () => {
    setTab('applications');
    const platform = makePlatform({ applications: applicants });
    (usePlatform as jest.Mock).mockReturnValue({ platform });

    renderWithNextIntl(<CitizensFunnelPage />);

    expect(await screen.findByText('Ada Lovelace')).toBeInTheDocument();
    // Let any runaway effect re-fire before counting.
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(platform.user.get).toHaveBeenCalledTimes(1);
    expect(platform.user.getCount).toHaveBeenCalledTimes(1);
    expect(citizenTotals).toHaveBeenCalledTimes(1);
    expect(citizenTotals).toHaveBeenCalledWith({
      userIds: ['user-1', 'user-2'],
    });
    expect(calledProcedures()).not.toContain(
      'trpc.financeApplication.list.query',
    );
  });

  it('shows financed tokens and overdue plans from citizenTotals', async () => {
    setTab('applications');
    const platform = makePlatform({ applications: applicants });
    (usePlatform as jest.Mock).mockReturnValue({ platform });
    citizenTotals.mockResolvedValue({
      financedTokens: { 'user-1': 0, 'user-2': 12 },
      delinquent: ['user-1'],
    });

    renderWithNextIntl(<CitizensFunnelPage />);

    expect(await screen.findByText('+12 financed')).toBeInTheDocument();
    expect(screen.getAllByText('Finance overdue')).toHaveLength(1);
  });

  it('asks citizenTotals for the members each tab shows', async () => {
    setTab('citizens');
    const platform = makePlatform({ applications: applicants, citizens });
    (usePlatform as jest.Mock).mockReturnValue({ platform });
    mockedCitizenNights.mockResolvedValue({ nightsByUser: {}, bookings: 0 });

    renderWithNextIntl(<CitizensFunnelPage />);

    expect(await screen.findByText('Alan Turing')).toBeInTheDocument();
    expect(citizenTotals).toHaveBeenCalledWith({
      userIds: ['user-1', 'user-2'],
    });
    expect(citizenTotals).toHaveBeenCalledWith({
      userIds: ['citizen-1', 'citizen-2'],
    });
  });

  it('counts every application in the stage strip, not just one page', async () => {
    setTab('applications');
    const platform = makePlatform({ applications: applicants });
    (usePlatform as jest.Mock).mockReturnValue({ platform });

    renderWithNextIntl(<CitizensFunnelPage />);

    await screen.findByText('Ada Lovelace');
    // Ada has nights, tokens and 3 of the 1 required vouches -> ready.
    const ready = screen.getByRole('button', { name: /ready/i });
    expect(ready.textContent).toContain('1');
    // Grace has 2 nights and no tokens -> presence.
    const presence = screen.getByRole('button', { name: /presence/i });
    expect(presence.textContent).toContain('1');
  });

  it('reads window presence in one batched booking query, not one per citizen', async () => {
    setTab('citizens');
    const platform = makePlatform({ applications: applicants, citizens });
    (usePlatform as jest.Mock).mockReturnValue({ platform });
    mockedCitizenNights.mockResolvedValue({
      nightsByUser: { 'citizen-1': 35, 'citizen-2': 0 },
      bookings: 2,
    });
    trpcMock.proposal.list.query.mockResolvedValue([recentProposal]);

    renderWithNextIntl(<CitizensFunnelPage />);

    expect(await screen.findByText('Alan Turing')).toBeInTheDocument();
    await waitFor(() => {
      expect(mockedCitizenNights).toHaveBeenCalledTimes(1);
    });
    // 35 nights clears the 28-night floor; the citizen with none is at risk.
    expect(screen.getByText('Met')).toBeInTheDocument();
    expect(screen.getByText('At risk (1)')).toBeInTheDocument();
  });

  it('ranks every candidate on Recommended, with no readiness cutoff', async () => {
    setTab('recommended');
    const platform = makePlatform({
      applications: applicants,
      recommended: candidates,
    });
    (usePlatform as jest.Mock).mockReturnValue({ platform });

    renderWithNextIntl(<CitizensFunnelPage />);

    // 30% ready — the old threshold filtered this person out entirely.
    expect(await screen.findByText('Barely Ready')).toBeInTheDocument();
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
      const platform = makePlatform({
        applications: applicants,
        recommended: candidates,
      });
      (usePlatform as jest.Mock).mockReturnValue({ platform });

      const { unmount } = renderWithNextIntl(<CitizensFunnelPage />);

      const strip = await screen.findByRole('toolbar', {
        name: 'Application stages',
      });
      // Real counts, not zeroes: Ada is ready, Grace is at presence.
      await waitFor(() => {
        expect(
          within(strip).getByRole('button', { name: /ready/i }).textContent,
        ).toContain('1');
      });
      expect(
        within(strip).getByRole('button', { name: /citizens/i }).textContent,
      ).toContain(String(citizens.length));
      unmount();
    }
  });

  it('queries Recommended on fields the user model actually has', async () => {
    setTab('recommended');
    const platform = makePlatform({
      applications: applicants,
      recommended: candidates,
    });
    (usePlatform as jest.Mock).mockReturnValue({ platform });

    renderWithNextIntl(<CitizensFunnelPage />);

    await screen.findByText('Barely Ready');
    const where = platform.user.get.mock.calls
      .map(([filter]: any[]) => filter?.where)
      .find((w: any) => w?.roles?.$nin);
    // `presence` is not a field on the API's user model, so the API rejects the
    // whole `where` — which took the stage strip down with it.
    expect(JSON.stringify(where)).not.toContain('"presence"');
  });

  it('keeps the stage strip when only the tab query fails', async () => {
    setTab('recommended');
    const platform = makePlatform({ applications: applicants });
    platform.user.get.mockImplementation(async (filter: any) => {
      if (filter?.where?.$and) {
        return { results: { toJS: () => applicants } };
      }
      // How the platform context reports a failed read.
      return undefined;
    });
    (usePlatform as jest.Mock).mockReturnValue({ platform });

    renderWithNextIntl(<CitizensFunnelPage />);

    expect(await screen.findByRole('alert')).toBeInTheDocument();
    const strip = screen.getByRole('toolbar', { name: 'Application stages' });
    expect(
      within(strip).getByRole('button', { name: /ready/i }).textContent,
    ).toContain('1');
    expect(
      within(strip).getByRole('button', { name: /citizens/i }).textContent,
    ).toContain(String(citizens.length));
  });

  it('shows the wallet, KYC and financing detail on an application card', async () => {
    setTab('applications');
    const platform = makePlatform({ applications: applicants });
    (usePlatform as jest.Mock).mockReturnValue({ platform });

    renderWithNextIntl(<CitizensFunnelPage />);

    await screen.findByText('Ada Lovelace');
    expect(screen.getByText('30 $TDF')).toBeInTheDocument();
    expect(screen.getByText('41 $Presence')).toBeInTheDocument();
    expect(screen.getByText('6 $Sweat')).toBeInTheDocument();
    expect(screen.getByText('KYC')).toBeInTheDocument();
    expect(screen.getByText('Wanderer')).toBeInTheDocument();
    expect(screen.getByText('pending-payment')).toBeInTheDocument();
    expect(screen.getByText('20 TDF')).toBeInTheDocument();
    expect(screen.getByText('€1500')).toBeInTheDocument();
    expect(screen.getByText(/0x1111/)).toBeInTheDocument();
    // Grace has none of it — the pills stay off rather than rendering zeroes.
    expect(screen.queryByText('0 $TDF')).not.toBeInTheDocument();
  });

  it('surfaces a failed read instead of showing an empty funnel', async () => {
    setTab('applications');
    const platform = makePlatform({ applications: applicants });
    // The platform context resolves with `undefined` when a read fails.
    platform.user.get.mockResolvedValue(undefined);
    (usePlatform as jest.Mock).mockReturnValue({ platform });

    renderWithNextIntl(<CitizensFunnelPage />);

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Could not load citizen funnel data.',
    );
  });

  it('treats unreadable booking data as unknown rather than zero nights', async () => {
    setTab('citizens');
    const platform = makePlatform({ applications: applicants, citizens });
    (usePlatform as jest.Mock).mockReturnValue({ platform });
    mockedCitizenNights.mockRejectedValue(new Error('401'));
    trpcMock.proposal.list.query.mockResolvedValue([recentProposal]);

    renderWithNextIntl(<CitizensFunnelPage />);

    expect(await screen.findByText('Alan Turing')).toBeInTheDocument();
    expect(screen.getByText('At risk (0)')).toBeInTheDocument();
    expect(
      screen.getAllByText('Presence for this window could not be read.').length,
    ).toBe(2);
  });
});
