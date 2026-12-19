import { useRouter } from 'next/router';

import { render, screen } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';

import { useAuth } from '../contexts/auth';
import messagesBase from '../locales/base-en.json';
import PerformancePage from '../pages/dashboard/performance';

jest.mock('../contexts/auth', () => ({ useAuth: jest.fn() }));
jest.mock('../hooks/useRBAC', () => () => ({ hasAccess: () => true }));
jest.mock('../components/Dashboard/useDashboardFeatures', () => ({
  useDashboardFeatures: () => ({ features: {} }),
}));
jest.mock('../components/Dashboard/dashboardBlocks', () => ({
  getVisiblePerformanceBlockIds: () => ['stays'],
}));
jest.mock('../components/Dashboard/AdminLayout', () => ({
  __esModule: true,
  default: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));
jest.mock('../pages/dashboard/performance/components/StaysFunnel', () => ({
  __esModule: true,
  default: () => <div>stays funnel</div>,
}));

const renderPage = (timeFrame: string) => {
  jest.mocked(useRouter).mockReturnValue({
    query: { time_frame: timeFrame },
    isReady: true,
  } as unknown as ReturnType<typeof useRouter>);
  return render(
    <NextIntlClientProvider
      locale="en"
      messages={messagesBase as any}
      timeZone="Europe/Lisbon"
    >
      <PerformancePage />
    </NextIntlClientProvider>,
  );
};

describe('performance page', () => {
  beforeEach(() => {
    jest.mocked(useAuth).mockReturnValue({
      user: { _id: 'admin_1', roles: ['admin'] },
    } as never);
  });

  it('shows the funnels for a preset range', () => {
    renderPage('month');
    expect(screen.getByText('stays funnel')).toBeInTheDocument();
  });

  it('asks for both dates instead of showing funnels for a half-filled custom range', () => {
    renderPage('custom');
    expect(
      screen.getByText(messagesBase.dashboard_performance_incomplete_range),
    ).toBeInTheDocument();
    expect(screen.queryByText('stays funnel')).not.toBeInTheDocument();
  });
});
