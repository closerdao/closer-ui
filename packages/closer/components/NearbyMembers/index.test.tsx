import React from 'react';

import { fireEvent, screen, waitFor } from '@testing-library/react';

import { renderWithNextIntl } from '../../test/utils';
import { fetchNearbyUsers, updateMe } from '../../utils/users';
import NearbyMembers from './index';

const location = { type: 'Point', coordinates: [-8.6, 38.0] };

jest.mock('../../contexts/auth', () => ({
  useAuth: () => ({
    isAuthenticated: true,
    user: {
      _id: 'u1',
      settings: { newsletter_weekly: true, homes: ['lisbon'] },
    },
    refetchUser: jest.fn(),
  }),
}));

jest.mock('../../utils/users', () => ({
  fetchNearbyUsers: jest.fn(),
  updateMe: jest.fn(),
}));

jest.mock('../../utils/userLocation', () => ({
  ...jest.requireActual('../../utils/userLocation'),
  captureBrowserUserLocation: jest.fn(async () => location),
}));

describe('NearbyMembers', () => {
  it('keeps the other settings when sharing a location', async () => {
    (fetchNearbyUsers as jest.Mock).mockResolvedValue([]);
    (updateMe as jest.Mock).mockResolvedValue({});
    renderWithNextIntl(<NearbyMembers />);

    fireEvent.click(await screen.findByRole('button'));

    await waitFor(() =>
      expect(updateMe).toHaveBeenCalledWith({
        location,
        settings: {
          newsletter_weekly: true,
          homes: ['lisbon'],
          nearby_members_enabled: true,
        },
      }),
    );
  });
});
