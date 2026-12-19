import type { ComponentType } from 'react';

import { fireEvent, screen, waitFor } from '@testing-library/react';

import MemberPage from '../pages/members/[slug]';
import { updateMe } from '../utils/users';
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
const mockSetUser = jest.fn();

jest.mock('../contexts/auth', () => ({
  useAuth: () => ({
    isAuthenticated: true,
    user: { _id: 'member_1', roles: ['member'] },
    refetchUser: mockRefetchUser,
  }),
}));

jest.mock('../contexts/platform', () => ({
  usePlatform: () => ({ platform: { user: { set: mockSetUser } } }),
}));

jest.mock('../hooks/useAttendedEvents', () => ({
  useAttendedEvents: () => ({ eventIds: [] }),
}));

jest.mock('../utils/users', () => ({
  ...jest.requireActual('../utils/users'),
  updateMe: jest.fn(),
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
  default: () => null,
}));

describe('member profile links', () => {
  it('deleting a link shows the saved links and no error', async () => {
    const saved = { ...member, links: [SITE] };
    (updateMe as jest.Mock).mockResolvedValue(saved);
    const Page = MemberPage as unknown as ComponentType<
      Record<string, unknown>
    >;
    const { container } = renderWithNextIntl(<Page member={member} />);

    const githubItem = screen.getByTitle(GITHUB.url).closest('li')!;
    fireEvent.click(githubItem.querySelector('a[href="#"]')!);

    await waitFor(() =>
      expect(screen.queryByTitle(GITHUB.url)).not.toBeInTheDocument(),
    );
    expect(updateMe).toHaveBeenCalledWith({ links: [SITE] });
    expect(mockSetUser).toHaveBeenCalledWith(saved);
    expect(screen.getByTitle(SITE.url)).toBeInTheDocument();
    expect(container).not.toHaveTextContent(/error/i);
  });
});
