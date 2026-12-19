import { PropsWithChildren } from 'react';

import { render } from '@testing-library/react';
import type { Properties } from 'posthog-js';

import type { User } from '../auth/types';
import { PostHogProvider } from '../posthog';

jest.mock('posthog-js/react', () => ({
  PostHogProvider: ({ children }: PropsWithChildren) => <>{children}</>,
}));

const identifyUser = jest.fn<void, [string, Properties?]>();
const resetUser = jest.fn<void, []>();
const initPostHog = jest.fn<boolean, [unknown?]>();
const setErrorReportPersonalTerms = jest.fn<void, [unknown?]>();
jest.mock('../../utils/posthog', () => ({
  identifyUser: (...a: [string, Properties?]) => identifyUser(...a),
  resetUser: (...a: []) => resetUser(...a),
  initPostHog: (...a: [unknown?]) => initPostHog(...a),
  setErrorReportPersonalTerms: (...a: [unknown?]) =>
    setErrorReportPersonalTerms(...a),
  posthog: {},
}));

const mockGeneral = { appName: 'tdf', platformName: 'TDF' };
jest.mock('../../hooks/useConfig', () => ({
  useConfig: () => ({ general: mockGeneral }),
}));

let mockUser:
  | (Pick<User, '_id' | 'roles'> & Partial<Pick<User, 'email' | 'screenname'>>)
  | null = null;
let mockIsLoading = false;
jest.mock('../auth', () => ({
  useAuth: () => ({ user: mockUser, isLoading: mockIsLoading }),
}));

beforeEach(() => {
  mockUser = null;
  mockIsLoading = false;
  identifyUser.mockClear();
  resetUser.mockClear();
  initPostHog.mockClear();
  setErrorReportPersonalTerms.mockClear();
});

it('initialises on mount with the platform config and clears a persisted identity after auth resolves anonymous', () => {
  render(
    <PostHogProvider>
      <div />
    </PostHogProvider>,
  );
  expect(initPostHog).toHaveBeenCalledTimes(1);
  expect(initPostHog).toHaveBeenCalledWith(mockGeneral);
  expect(identifyUser).not.toHaveBeenCalled();
  expect(resetUser).toHaveBeenCalledTimes(1);
});

it('waits for auth hydration before clearing a persisted identity', () => {
  mockIsLoading = true;
  const { rerender } = render(
    <PostHogProvider>
      <div />
    </PostHogProvider>,
  );
  expect(resetUser).not.toHaveBeenCalled();
  mockIsLoading = false;
  rerender(
    <PostHogProvider>
      <div />
    </PostHogProvider>,
  );
  expect(resetUser).toHaveBeenCalledTimes(1);
});

it('identifies on login (id + roles only) and resets on logout', () => {
  const { rerender } = render(
    <PostHogProvider>
      <div />
    </PostHogProvider>,
  );
  mockUser = { _id: 'u1', email: 'a@b.c', roles: ['member'] };
  rerender(
    <PostHogProvider>
      <div />
    </PostHogProvider>,
  );
  expect(identifyUser).toHaveBeenCalledTimes(1);
  expect(identifyUser).toHaveBeenCalledWith('u1', { roles: ['member'] });
  expect(identifyUser.mock.calls[0][1]).not.toHaveProperty('email');

  rerender(
    <PostHogProvider>
      <div />
    </PostHogProvider>,
  );
  expect(identifyUser).toHaveBeenCalledTimes(1);

  mockUser = { _id: 'u1', roles: ['member', 'citizen'] };
  rerender(
    <PostHogProvider>
      <div />
    </PostHogProvider>,
  );
  expect(identifyUser).toHaveBeenCalledTimes(2);
  expect(identifyUser).toHaveBeenLastCalledWith('u1', {
    roles: ['member', 'citizen'],
  });

  mockUser = null;
  rerender(
    <PostHogProvider>
      <div />
    </PostHogProvider>,
  );
  expect(resetUser).toHaveBeenCalledTimes(2);
});

it('keeps the member name out of error reports while signed in, and drops it on logout', () => {
  mockUser = { _id: 'u1', roles: ['member'], screenname: 'Ada Lovelace' };
  const { rerender } = render(
    <PostHogProvider>
      <div />
    </PostHogProvider>,
  );
  expect(setErrorReportPersonalTerms).toHaveBeenLastCalledWith([
    'Ada Lovelace',
  ]);

  mockUser = null;
  rerender(
    <PostHogProvider>
      <div />
    </PostHogProvider>,
  );
  expect(setErrorReportPersonalTerms).toHaveBeenLastCalledWith([undefined]);
});
