import React from 'react';

import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { TRPCClientError } from '@trpc/client';

import { calledProcedures, trpcMock } from '../../test/trpcMock';
import { renderWithNextIntl } from '../../test/utils';
import CitizenWhyPage from './why';

jest.mock('../../utils/trpc', () =>
  require('../../test/trpcMock').mockTrpcModule(),
);

const mockPush = jest.fn();
jest.mock('next/router', () => ({
  useRouter: () => ({
    query: {},
    pathname: '/citizenship/why',
    asPath: '/citizenship/why',
    push: mockPush,
    replace: jest.fn(),
  }),
}));

const mockRefetchUser = jest.fn(() => Promise.resolve());
jest.mock('../../contexts/auth', () => ({
  useAuth: () => ({
    user: { _id: 'u1', roles: [], referredBy: 'r1' },
    isLoading: false,
    refetchUser: mockRefetchUser,
  }),
}));

jest.mock('../../contexts/platform', () => ({
  usePlatform: () => ({ platform: {} }),
}));

const mockCitizenshipConfig = { enabled: true };
jest.mock('../../utils/cachedConfig.helpers', () => ({
  getCachedConfig: () => mockCitizenshipConfig,
}));

jest.mock('../../utils/metrics', () => ({
  logMetric: jest.fn(() => Promise.resolve()),
}));

const saveWhy = trpcMock.citizenship.saveWhy.mutate;

const renderPage = async () => {
  renderWithNextIntl(<CitizenWhyPage />);
  // The referrer pill shows once the on-load user fetch settles.
  await screen.findByText('Ref');
};

const answer = async (text: string) => {
  await userEvent.type(screen.getByLabelText(/why/i), text);
  await userEvent.click(screen.getByRole('button', { name: /continue/i }));
};

beforeAll(() => {
  process.env.NEXT_PUBLIC_FEATURE_CITIZENSHIP = 'true';
});

beforeEach(() => {
  mockPush.mockClear();
  mockRefetchUser.mockClear();
  trpcMock.user.get.query.mockResolvedValue({ _id: 'r1', screenname: 'Ref' });
});

describe('/citizenship/why', () => {
  afterEach(() => {
    process.env.NEXT_PUBLIC_FEATURE_CITIZENSHIP = 'true';
    mockCitizenshipConfig.enabled = true;
  });

  it('is not found while the citizenship env switch is off', async () => {
    process.env.NEXT_PUBLIC_FEATURE_CITIZENSHIP = 'false';
    renderWithNextIntl(<CitizenWhyPage />);

    expect(screen.queryByLabelText(/why/i)).not.toBeInTheDocument();
  });

  it('is not found while the citizenship config switch is off', async () => {
    mockCitizenshipConfig.enabled = false;
    renderWithNextIntl(<CitizenWhyPage />);

    expect(screen.queryByLabelText(/why/i)).not.toBeInTheDocument();
  });

  it('posts nothing on load', async () => {
    await renderPage();

    expect(calledProcedures()).toEqual(['trpc.user.get.query']);
  });

  it('saves the why and moves on to validation', async () => {
    saveWhy.mockResolvedValue({ status: 'success' });
    await renderPage();

    await answer('I want to live here');

    expect(saveWhy).toHaveBeenCalledWith({ why: 'I want to live here' });
    await waitFor(() =>
      expect(mockPush).toHaveBeenCalledWith(
        '/citizenship/validation?intent=apply',
      ),
    );
    expect(mockRefetchUser).toHaveBeenCalled();
  });

  it('shows a refused save and stays on the page', async () => {
    saveWhy.mockRejectedValue(
      new TRPCClientError('You are already a citizen', {
        result: {
          error: {
            message: 'You are already a citizen',
            code: -32600,
            data: { code: 'BAD_REQUEST', httpStatus: 400, zodError: null },
          },
        },
      }),
    );
    await renderPage();

    await answer('I want to live here');

    expect(
      await screen.findByText('You are already a citizen'),
    ).toBeInTheDocument();
    expect(mockPush).not.toHaveBeenCalled();
  });
});
