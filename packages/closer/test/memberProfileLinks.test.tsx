import type { ComponentType } from 'react';

import { fireEvent, screen, waitFor } from '@testing-library/react';

import MemberPage from '../pages/members/[slug]';
import { patchMe } from '../utils/users';
import { renderWithNextIntl } from './utils';

const MEMBER_ID = 'member_1';
const GITHUB = { name: 'GitHub', url: 'https://github.com/ada' };
const SITE = { name: 'Website', url: 'https://ada.example' };

const member = {
  _id: MEMBER_ID,
  slug: 'ada',
  screenname: 'Ada',
  roles: ['member'],
  links: [GITHUB, SITE],
};

const mockRefetchUser = jest.fn(() => Promise.resolve());
const mockPlatform = {};

jest.mock('../contexts/auth', () => ({
  useAuth: () => ({
    isAuthenticated: true,
    user: { _id: 'member_1', roles: ['member'] },
    refetchUser: mockRefetchUser,
  }),
}));

jest.mock('../contexts/platform', () => ({
  usePlatform: () => ({ platform: mockPlatform }),
}));

jest.mock('../hooks/useAttendedEvents', () => ({
  useAttendedEvents: () => ({ eventIds: [] }),
}));

jest.mock('../utils/users', () => ({
  ...jest.requireActual('../utils/users'),
  patchMe: jest.fn(),
}));

jest.mock('../utils/userReports', () => ({
  fetchIsReported: jest.fn(() => Promise.resolve(false)),
  createUserReport: jest.fn(),
  withdrawReport: jest.fn(),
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

jest.mock('../components/Vouching', () => ({
  __esModule: true,
  default: ({ minVouchingStayDuration }: { minVouchingStayDuration: number }) =>
    `min stay ${minVouchingStayDuration}`,
}));

jest.mock('../utils/featureRegistry', () => ({
  ...jest.requireActual('../utils/featureRegistry'),
  isFeatureEnabled: (feature: string) => feature === 'citizenship',
}));

jest.mock('../utils/cachedConfig.helpers', () => ({
  getCachedConfig: (slug: string) =>
    slug === 'citizenship'
      ? { enabled: true, minVouchingStayDuration: 30 }
      : null,
}));

describe('member profile links', () => {
  it('deleting a link shows the saved links and no error', async () => {
    jest.mocked(patchMe).mockResolvedValue({} as never);
    const Page = MemberPage as unknown as ComponentType<
      Record<string, unknown>
    >;
    const { container } = renderWithNextIntl(<Page member={member} />);

    const githubItem = screen.getByTitle(GITHUB.url).closest('li')!;
    fireEvent.click(githubItem.querySelector('a[href="#"]')!);

    await waitFor(() =>
      expect(screen.queryByTitle(GITHUB.url)).not.toBeInTheDocument(),
    );
    expect(patchMe).toHaveBeenCalledWith(mockPlatform, MEMBER_ID, {
      links: [SITE],
    });
    expect(screen.getByTitle(SITE.url)).toBeInTheDocument();
    expect(container).not.toHaveTextContent(/error/i);
  });

  it('vouching takes its minimum stay from the citizenship config', () => {
    const Page = MemberPage as unknown as ComponentType<
      Record<string, unknown>
    >;
    const { container } = renderWithNextIntl(<Page member={member} />);

    expect(container).toHaveTextContent('min stay 30');
  });
});
