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

describe('/settings/referrals', () => {
  beforeEach(() => {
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

  it('shows how many citizens the member referred', async () => {
    renderWithNextIntl(<ReferralsPage />);

    const row = (await screen.findByText('Citizens onboarded')).parentElement!;
    await waitFor(() => expect(within(row).getByText('3')).toBeInTheDocument());
  });
});
