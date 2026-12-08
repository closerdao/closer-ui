import React from 'react';

import { render } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';

import { PlatformProvider } from '../contexts/platform';
import messagesBase from '../locales/base-en.json';
import CitizensFunnelPage from '../pages/dashboard/citizens/[tab]';
import SalesDashboardPage from '../pages/dashboard/sales/[tab]';
import FinancedApplicationDetailPage from '../pages/dashboard/sales/financed/[applicationId]';
import { calledProcedures } from './trpcMock';

jest.mock('../utils/trpc', () => require('./trpcMock').mockTrpcModule());

const mockQuery: Record<string, string> = {};
jest.mock('next/router', () => ({
  useRouter: () => ({
    query: mockQuery,
    isReady: true,
    asPath: '/',
    push: jest.fn(),
    replace: jest.fn(),
  }),
}));

jest.mock('../components/Dashboard/AdminLayout', () => ({
  __esModule: true,
  default: ({ children }: { children: React.ReactNode }) => (
    <div>{children}</div>
  ),
}));

jest.mock('../contexts/auth', () => ({
  useAuth: () => ({ user: null, isLoading: false }),
}));

// RBAC that admits a signed-out visitor still triggers no plan read.
jest.mock('../hooks/useRBAC', () => ({
  __esModule: true,
  default: () => ({ hasAccess: () => true }),
}));

jest.mock('../hooks/useConfig', () => ({
  useConfig: () => ({ citizenship: { enabled: true } }),
}));

jest.mock('../utils/cachedConfig.helpers', () => ({
  getCachedConfig: jest.fn(() => null),
}));

const renderPage = (page: React.ReactElement) =>
  render(
    <NextIntlClientProvider
      locale="en"
      messages={messagesBase}
      timeZone="Europe/Lisbon"
    >
      <PlatformProvider>{page}</PlatformProvider>
    </NextIntlClientProvider>,
  );

const planReads = () =>
  calledProcedures().filter((path) =>
    path.startsWith('trpc.financeApplication.'),
  );

const settle = () => new Promise((resolve) => setTimeout(resolve, 50));

describe('plan reads for a signed-out visitor', () => {
  const citizenship = process.env.NEXT_PUBLIC_FEATURE_CITIZENSHIP;
  beforeAll(() => {
    process.env.NEXT_PUBLIC_FEATURE_CITIZENSHIP = 'true';
  });
  afterAll(() => {
    process.env.NEXT_PUBLIC_FEATURE_CITIZENSHIP = citizenship;
  });

  it('the financed plan page reads nothing', async () => {
    Object.assign(mockQuery, { applicationId: 'plan-1' });
    renderPage(<FinancedApplicationDetailPage />);
    await settle();
    expect(planReads()).toEqual([]);
  });

  it('the financed tab of the sales dashboard reads nothing', async () => {
    Object.assign(mockQuery, { tab: 'financed' });
    renderPage(<SalesDashboardPage />);
    await settle();
    expect(planReads()).toEqual([]);
  });

  it('the citizens dashboard reads nothing', async () => {
    Object.assign(mockQuery, { tab: 'applications' });
    renderPage(<CitizensFunnelPage />);
    await settle();
    expect(planReads()).toEqual([]);
  });
});
