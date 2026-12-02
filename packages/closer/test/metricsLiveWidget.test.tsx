import React from 'react';

import MetricsLiveWidget from '../components/Dashboard/MetricsLiveWidget';

import { waitFor } from '@testing-library/react';

import { usePlatform } from '../contexts/platform';
import { loadLiveInteractions } from '../utils/community';
import { loadUsers } from '../utils/users';
import { renderWithNextIntl } from './utils';

jest.mock('../contexts/platform', () => ({
  usePlatform: jest.fn(),
}));

jest.mock('../utils/community', () => ({
  loadLiveInteractions: jest.fn(),
}));

jest.mock('../utils/users', () => ({
  loadUsers: jest.fn(),
}));

describe('MetricsLiveWidget', () => {
  it('loads the visitors it has no profile for through loadUsers', async () => {
    const user = { get: jest.fn() };
    (usePlatform as jest.Mock).mockReturnValue({
      platform: { interaction: {}, user },
    });
    (loadLiveInteractions as jest.Mock).mockResolvedValue({
      results: {
        toJS: () => [
          { _id: 'i1', user: 'u1' },
          { _id: 'i2', user: 'u1' },
        ],
      },
    });
    (loadUsers as jest.Mock).mockResolvedValue({ results: { toJS: () => [] } });

    renderWithNextIntl(<MetricsLiveWidget />);

    await waitFor(() =>
      expect(loadUsers).toHaveBeenCalledWith(
        { user },
        { where: { _id: { $in: ['u1'] } }, limit: 1 },
        { force: true },
      ),
    );
    expect(user.get).not.toHaveBeenCalled();
  });
});
