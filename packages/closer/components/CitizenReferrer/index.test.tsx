import React from 'react';

import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { trpcMock } from '../../test/trpcMock';
import { renderWithNextIntl } from '../../test/utils';
import CitizenReferrer from './index';

jest.mock('../../utils/trpc', () =>
  require('../../test/trpcMock').mockTrpcModule(),
);

const mockUser: { _id: string; referredBy?: string } = { _id: 'u1' };
const mockRefetchUser = jest.fn(() => Promise.resolve());
jest.mock('../../contexts/auth', () => ({
  useAuth: () => ({ user: mockUser, refetchUser: mockRefetchUser }),
}));

const REFERRER = { _id: 'r1', screenname: 'Ref' };
// The store's patch runs the request it is handed.
const mockPlatform = {
  user: {
    patch: (_id: string, _data: unknown, opts: { load: () => unknown }) =>
      opts.load(),
  },
};
jest.mock('../../contexts/platform', () => ({
  usePlatform: () => ({ platform: mockPlatform }),
}));

beforeEach(() => {
  delete mockUser.referredBy;
  mockRefetchUser.mockClear();
});

describe('CitizenReferrer', () => {
  it('saves the member picked as referrer', async () => {
    trpcMock.user.list.query.mockResolvedValue([REFERRER]);
    trpcMock.user.updateMe.mutate.mockResolvedValue({});
    renderWithNextIntl(<CitizenReferrer />);

    await userEvent.type(
      screen.getByPlaceholderText('Search members by name...'),
      'Ref',
    );
    await userEvent.click(await screen.findByText('Ref'));

    await waitFor(() =>
      expect(trpcMock.user.updateMe.mutate).toHaveBeenCalledWith({
        referredBy: REFERRER._id,
      }),
    );
    expect(mockRefetchUser).toHaveBeenCalled();
    // Payouts follow the referrer, so a saved pick offers no second choice.
    expect(await screen.findByText('Ref')).toBeInTheDocument();
    expect(
      screen.queryByPlaceholderText('Search members by name...'),
    ).not.toBeInTheDocument();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('shows an earlier referrer instead of asking', async () => {
    mockUser.referredBy = REFERRER._id;
    trpcMock.user.get.query.mockResolvedValue(REFERRER);
    renderWithNextIntl(<CitizenReferrer />);

    expect(await screen.findByText('Ref')).toBeInTheDocument();
    expect(screen.queryByText('Who referred you?')).not.toBeInTheDocument();
  });
});
