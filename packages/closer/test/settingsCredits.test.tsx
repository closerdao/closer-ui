import React from 'react';

import { screen } from '@testing-library/react';

import CreditsPage from '../pages/settings/credits';
import { renderWithNextIntl } from './utils';

jest.mock('next/router', () => ({
  useRouter: () => ({ query: {}, asPath: '/settings/credits' }),
}));

jest.mock('../contexts/auth', () => ({
  useAuth: () => ({ user: null, isAuthenticated: false }),
}));

jest.mock('../contexts/platform', () => ({
  usePlatform: () => ({
    platform: {
      credits: {
        getBalance: jest.fn(() => Promise.resolve()),
        findBalance: () => 4,
      },
    },
  }),
}));

const mockConfig: Record<string, unknown> = { credit: { enabled: true } };
jest.mock('../hooks/useConfig', () => ({ useConfig: () => mockConfig }));

jest.mock('../components/CreditsBuyCta', () => () => null);
jest.mock('../components/CreditsDemo', () => () => null);
jest.mock('../components/CreditsSubscriptionOffers', () => () => null);
jest.mock('../components/Profile', () => () => null);

describe('/settings/credits', () => {
  const flag = process.env.NEXT_PUBLIC_FEATURE_CARROTS;

  beforeEach(() => {
    process.env.NEXT_PUBLIC_FEATURE_CARROTS = 'true';
    mockConfig.credit = { enabled: true };
  });

  afterAll(() => {
    if (flag === undefined) delete process.env.NEXT_PUBLIC_FEATURE_CARROTS;
    else process.env.NEXT_PUBLIC_FEATURE_CARROTS = flag;
  });

  it('shows the balance when both credit switches are on', () => {
    renderWithNextIntl(<CreditsPage />);

    expect(screen.getByText('Your balance')).toBeInTheDocument();
  });

  it('is not found while the credit config switch is off', () => {
    mockConfig.credit = { enabled: false };
    renderWithNextIntl(<CreditsPage />);

    expect(screen.queryByText('Your balance')).toBeNull();
  });

  it('is not found while the credits env flag is off', () => {
    process.env.NEXT_PUBLIC_FEATURE_CARROTS = 'false';
    renderWithNextIntl(<CreditsPage />);

    expect(screen.queryByText('Your balance')).toBeNull();
  });
});
