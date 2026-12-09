import React from 'react';

import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { useAuth } from '../contexts/auth';
import VillagesPage from '../pages/villages/index';
import { trpcMock } from './trpcMock';
import { renderWithNextIntl } from './utils';

jest.mock('../contexts/auth', () => ({
  useAuth: jest.fn(),
}));

jest.mock('../utils/trpc', () => require('./trpcMock').mockTrpcModule());

const villageList = trpcMock.village.list.query;

const village = (
  name: string,
  onboardingStatus: string,
  overrides: Record<string, unknown> = {},
) => ({
  _id: name,
  slug: name.toLowerCase(),
  name,
  country: 'Portugal',
  description: '',
  tags: [],
  coords: [-8.6, 41.1],
  onboardingStatus,
  ...overrides,
});

const villages = [
  village('Alder', 'live', {
    appUrl: 'https://alder.closer.earth',
    apiUrl: 'https://api.alder.closer.earth',
  }),
  village('Birch', 'subscribed'),
  village('Cedar', 'failed', { deployError: `DNS ${'x'.repeat(200)}` }),
  village('Dogwood', 'deploying'),
];

const signIn = (roles: string[]) =>
  (useAuth as jest.Mock).mockReturnValue({
    isAuthenticated: true,
    isLoading: false,
    user: { _id: 'u1', roles },
  });

const cardNames = () =>
  screen.getAllByRole('heading', { level: 3 }).map((h) => h.textContent);

const filterGroup = () =>
  screen.getByRole('group', { name: /filter villages by deploy status/i });

describe('the villages list deploy status', () => {
  beforeEach(() => {
    villageList.mockReset();
    villageList.mockResolvedValue(villages);
  });

  it('shows the public list unchanged to everyone else', async () => {
    signIn([]);
    renderWithNextIntl(<VillagesPage />);

    expect(await screen.findByText('Alder')).toBeInTheDocument();
    expect(cardNames()).toEqual(['Alder', 'Birch', 'Cedar', 'Dogwood']);
    expect(
      screen.queryByRole('group', { name: /filter villages/i }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByTestId('village-deploy-error'),
    ).not.toBeInTheDocument();
    expect(screen.queryByText(/open app/i)).not.toBeInTheDocument();
  });

  it.each(['admin', 'team', 'affiliate-manager'])(
    'gives %s the filters with counts and failed deploys first',
    async (role) => {
      signIn([role]);
      renderWithNextIntl(<VillagesPage />);

      expect(await screen.findByText('Alder')).toBeInTheDocument();
      expect(cardNames()).toEqual(['Cedar', 'Alder', 'Birch', 'Dogwood']);
      const pills = within(filterGroup()).getAllByRole('button');
      expect(pills.map((pill) => pill.textContent)).toEqual([
        'All4',
        'Deploy failed1',
        'Deploy requested0',
        'Deploying1',
        'Live on Closer1',
      ]);
    },
  );

  it('narrows to one status when its pill is pressed', async () => {
    signIn(['admin']);
    renderWithNextIntl(<VillagesPage />);
    await screen.findByText('Alder');

    await userEvent.click(
      within(filterGroup()).getByRole('button', { name: /deploying/i }),
    );

    expect(cardNames()).toEqual(['Dogwood']);
    expect(
      within(filterGroup()).getByRole('button', { name: /deploying/i }),
    ).toHaveAttribute('aria-pressed', 'true');
  });

  it('shows a truncated deploy error and the live links', async () => {
    signIn(['admin']);
    renderWithNextIntl(<VillagesPage />);
    await screen.findByText('Alder');

    const error = screen.getByTestId('village-deploy-error');
    expect(error.textContent?.endsWith('…')).toBe(true);
    expect(error).toHaveAttribute('title', `DNS ${'x'.repeat(200)}`);
    expect(screen.getByRole('link', { name: /open app/i })).toHaveAttribute(
      'href',
      'https://alder.closer.earth',
    );
    expect(screen.getByRole('link', { name: /open api/i })).toHaveAttribute(
      'href',
      'https://api.alder.closer.earth',
    );
  });
});
