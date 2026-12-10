import React from 'react';

import { screen, waitFor, within } from '@testing-library/react';

import { trpcMock } from '../../test/trpcMock';
import { renderWithNextIntl } from '../../test/utils';
import ReferralsPage from './referrals';

jest.mock('../../utils/trpc', () =>
  require('../../test/trpcMock').mockTrpcModule(),
);

jest.mock('../../contexts/auth', () => ({
  useAuth: () => ({
    user: { _id: 'u1', roles: ['member'] },
    isAuthenticated: true,
  }),
}));

const mockConfig: Record<string, unknown> = {};
jest.mock('../../hooks/useConfig', () => ({ useConfig: () => mockConfig }));

describe('/settings/referrals', () => {
  const flag = process.env.NEXT_PUBLIC_FEATURE_REFERRAL;

  afterAll(() => {
    if (flag === undefined) delete process.env.NEXT_PUBLIC_FEATURE_REFERRAL;
    else process.env.NEXT_PUBLIC_FEATURE_REFERRAL = flag;
  });

  beforeEach(() => {
    process.env.NEXT_PUBLIC_FEATURE_REFERRAL = 'true';
    mockConfig.referral = { enabled: true };
    trpcMock.config.get.query.mockResolvedValue({
      slug: 'referral',
      value: { tokensPerCitizenReferred: 50 },
    });
    trpcMock.credit.list.query.mockResolvedValue([]);
    const count = (filters: { roles?: string[] }) =>
      Promise.resolve(filters.roles ? 3 : 9);
    trpcMock.user.count.query.mockImplementation(count);
    trpcMock.user.adminCount.query.mockImplementation(count);
  });

  it.each([
    ['config', () => (mockConfig.referral = { enabled: false })],
    ['env', () => (process.env.NEXT_PUBLIC_FEATURE_REFERRAL = 'false')],
  ])('is not found while the referral %s switch is off', (_half, off) => {
    off();
    renderWithNextIntl(<ReferralsPage />);

    expect(screen.queryByText('Citizens onboarded')).toBeNull();
  });

  it('shows how many citizens the member referred', async () => {
    renderWithNextIntl(<ReferralsPage />);

    const row = (await screen.findByText('Citizens onboarded')).parentElement!;
    await waitFor(() => expect(within(row).getByText('3')).toBeInTheDocument());
  });
});
