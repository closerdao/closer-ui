import type { ComponentType } from 'react';

import { waitFor } from '@testing-library/react';

import MemberPage from '../pages/members/[slug]';
import { calledProcedures, trpcMock } from './trpcMock';
import { renderWithNextIntl } from './utils';

const MEMBER_ID = 'member_1';
const member = {
  _id: MEMBER_ID,
  slug: 'ada',
  screenname: 'Ada',
  roles: ['member'],
};

let mockUser: { _id: string; roles: string[] } | null = null;

jest.mock('../utils/trpc', () => require('../test/trpcMock').mockTrpcModule());

jest.mock('../contexts/auth', () => ({
  useAuth: () => ({
    isAuthenticated: Boolean(mockUser),
    user: mockUser,
    refetchUser: jest.fn(),
  }),
}));

jest.mock('../contexts/platform', () => ({
  usePlatform: () => ({ platform: {} }),
}));

jest.mock('../utils/featureRegistry', () => ({
  ...jest.requireActual('../utils/featureRegistry'),
  isFeatureEnabled: (feature: string) => feature === 'events',
}));

jest.mock('../utils/village.utils', () => ({
  ...jest.requireActual('../utils/village.utils'),
  fetchUserVillageConnections: jest.fn(() => Promise.resolve([])),
}));

jest.mock('../components/EventsList', () => ({
  __esModule: true,
  default: () => null,
}));

jest.mock('../components/UserBookings', () => ({
  __esModule: true,
  default: () => null,
}));

const Page = MemberPage as unknown as ComponentType<Record<string, unknown>>;

describe('attended events on a member profile', () => {
  beforeEach(() => {
    trpcMock.booking.mine.query.mockResolvedValue({ bookings: [], total: 0 });
    trpcMock.ticket.byCreator.query.mockResolvedValue([]);
  });

  it('asks for nothing while signed out, then loads them once the member is known', async () => {
    mockUser = null;
    const { rerender } = renderWithNextIntl(<Page member={member} />);
    expect(calledProcedures()).toEqual([]);

    mockUser = { _id: MEMBER_ID, roles: ['member'] };
    rerender(<Page member={{ ...member }} />);

    await waitFor(() =>
      expect(trpcMock.ticket.byCreator.query).toHaveBeenCalledWith(
        expect.objectContaining({ userId: MEMBER_ID }),
      ),
    );
    expect(trpcMock.booking.mine.query).toHaveBeenCalledWith(
      expect.objectContaining({ userId: MEMBER_ID }),
    );
  });
});
