import { revokeRefreshToken } from '../authRefresh';
import { revokeSession } from '../authSession';

/**
 * Logout revokes the refresh token server-side (auth.logout) so the
 * token can't keep minting sessions after the user leaves. Revocation is
 * best-effort: local logout must complete even when the endpoint is missing
 * or down, and the call must bypass the api instance so a 401 can never
 * trigger the refresh-and-retry interceptor mid-logout.
 */
let accessToken: string | undefined;
let refreshToken: string | undefined;

jest.mock('../authStorage', () => ({
  getAccessToken: jest.fn(() => accessToken),
  getRefreshToken: jest.fn(() => refreshToken),
  getStoredAccountId: jest.fn(() => undefined),
  getAccessTokenExpiryMs: jest.fn(() => null),
  setTokens: jest.fn(),
  setStoredAccountId: jest.fn(),
  clearTokens: jest.fn(),
}));

jest.mock('../authSession', () => ({
  refreshSession: jest.fn(),
  revokeSession: jest.fn(),
}));

jest.mock('../interactionSession', () => ({
  applyInteractionIsHumanFromResponse: jest.fn(),
  ensureInteractionSession: jest.fn(async () => undefined),
  getStoredInteractionSessionKey: jest.fn(() => 'session-key'),
  refreshInteractionSession: jest.fn(async () => undefined),
}));

const mockedRevokeSession = revokeSession as jest.Mock;

describe('revokeRefreshToken', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    accessToken = 'access-user-a';
    refreshToken = 'refresh-user-a';
  });

  it('revokes the stored refresh token', async () => {
    mockedRevokeSession.mockResolvedValue(undefined);

    await revokeRefreshToken();

    expect(mockedRevokeSession).toHaveBeenCalledTimes(1);
    expect(mockedRevokeSession).toHaveBeenCalledWith('refresh-user-a');
  });

  it('does nothing when there is no refresh token to revoke', async () => {
    refreshToken = undefined;

    await revokeRefreshToken();

    expect(mockedRevokeSession).not.toHaveBeenCalled();
  });

  it('swallows endpoint failures so logout can proceed locally', async () => {
    mockedRevokeSession.mockRejectedValue(new Error('404 Not Found'));
    const errorSpy = jest.spyOn(console, 'error').mockImplementation(() => {});

    await expect(revokeRefreshToken()).resolves.toBeUndefined();

    errorSpy.mockRestore();
  });
});
