import { act, renderHook, waitFor } from '@testing-library/react';

import { trpcMock } from '../../../test/trpcMock';
import { clearTokens, setTokens } from '../../../utils/authStorage';
import { AuthProvider, useAuth } from '../auth';

jest.mock('../../../utils/trpc', () =>
  require('../../../test/trpcMock').mockTrpcModule(),
);
jest.mock('../../../firebaseLazy', () => ({
  signInWithGooglePopup: jest.fn(),
  signOutFirebase: jest.fn(() => Promise.resolve()),
}));
jest.mock('next-intl', () => ({ useTranslations: () => (key: string) => key }));

const me = trpcMock.user.me.query;

const renderAuth = async () => {
  const view = renderHook(() => useAuth(), { wrapper: AuthProvider });
  await waitFor(() => expect(view.result.current.isLoading).toBe(false));
  return view;
};

describe('refetchUser', () => {
  beforeEach(() => {
    clearTokens();
    me.mockResolvedValue({ _id: 'u1' });
  });

  it('asks for no user and shows no error without a session', async () => {
    const { result } = await renderAuth();
    await act(() => result.current.refetchUser());

    expect(me).not.toHaveBeenCalled();
    expect(result.current.error).toBeNull();
  });

  it('reads the user again with a session', async () => {
    setTokens('access', 'refresh');
    const { result } = await renderAuth();
    me.mockResolvedValue({ _id: 'u1', screenname: 'Ada' });
    await act(() => result.current.refetchUser());

    expect(result.current.user).toMatchObject({ screenname: 'Ada' });
  });

  it('reads the user when only the refresh token is left', async () => {
    localStorage.setItem('refresh_token', 'refresh');
    const { result } = await renderAuth();
    await act(() => result.current.refetchUser());

    expect(me).toHaveBeenCalledTimes(2);
  });
});
