import { act, renderHook, waitFor } from '@testing-library/react';

import { signInWithGooglePopup } from '../../../firebaseLazy';
import { trpcMock } from '../../../test/trpcMock';
import { clearTokens } from '../../../utils/authStorage';
import { AuthProvider, useAuth } from '../auth';

jest.mock('../../../utils/trpc', () =>
  require('../../../test/trpcMock').mockTrpcModule(),
);
jest.mock('../../../firebaseLazy', () => ({
  signInWithGooglePopup: jest.fn(),
  signOutFirebase: jest.fn(() => Promise.resolve()),
}));
jest.mock('next-intl', () => ({ useTranslations: () => (key: string) => key }));

const subscribe = trpcMock.newsletter.subscribe.mutate;

const signUpWithGoogle = async (options?: { emailConsent?: boolean }) => {
  const { result } = renderHook(() => useAuth(), { wrapper: AuthProvider });
  await waitFor(() => expect(result.current.isLoading).toBe(false));
  let outcome: { result: string | null } | undefined;
  await act(async () => {
    outcome = await result.current.authGoogle(options);
  });
  expect(outcome).toMatchObject({ result: 'signup' });
};

describe('mailing list on Google signup', () => {
  const flag = process.env.NEXT_PUBLIC_FEATURE_SIGNUP_SUBSCRIBE;

  beforeEach(() => {
    clearTokens();
    process.env.NEXT_PUBLIC_FEATURE_SIGNUP_SUBSCRIBE = 'true';
    (signInWithGooglePopup as jest.Mock).mockResolvedValue({
      email: 'ada@example.com',
      displayName: 'Ada',
      idToken: 'id-token',
    });
    trpcMock.auth.userExists.mutate.mockResolvedValue({
      doesUserExist: false,
    });
    trpcMock.auth.signup.mutate.mockResolvedValue({
      user: { _id: 'u1' },
      access_token: 'access',
      refresh_token: 'refresh',
    });
    subscribe.mockReset();
    subscribe.mockResolvedValue({ status: 'ok' });
  });

  afterAll(() => {
    if (flag === undefined)
      delete process.env.NEXT_PUBLIC_FEATURE_SIGNUP_SUBSCRIBE;
    else process.env.NEXT_PUBLIC_FEATURE_SIGNUP_SUBSCRIBE = flag;
  });

  it.each([undefined, { emailConsent: false }])(
    'does not subscribe someone who gave no consent (%p)',
    async (options) => {
      await signUpWithGoogle(options);

      expect(subscribe).not.toHaveBeenCalled();
    },
  );

  it('subscribes someone who ticked the box', async () => {
    await signUpWithGoogle({ emailConsent: true });

    expect(subscribe).toHaveBeenCalledWith(
      expect.objectContaining({ email: 'ada@example.com' }),
    );
  });
});
