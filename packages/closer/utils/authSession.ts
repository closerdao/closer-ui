import type { User } from '../contexts/auth/types';
import { plainTrpc, throwApiError } from './trpcBase';

// api.js imports this module, so it reaches the API without api.js or the trpc client's refresh link.

const LOGOUT_TIMEOUT_MS = 5000;

export type RefreshedSession = {
  results?: User;
  access_token?: string;
  refresh_token?: string;
};

// The next token pair and the user it belongs to.
export const refreshSession = async (
  refreshToken: string,
): Promise<RefreshedSession | undefined> => {
  const { user, ...tokens } = await plainTrpc()
    .auth.refresh.mutate({ refresh_token: refreshToken })
    .catch(throwApiError);
  return { ...tokens, results: user as unknown as User };
};

// Revokes the refresh token's session.
export const revokeSession = async (refreshToken: string): Promise<void> => {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), LOGOUT_TIMEOUT_MS);
  try {
    await plainTrpc().auth.logout.mutate(
      { refresh_token: refreshToken },
      { signal: controller.signal },
    );
  } finally {
    clearTimeout(timer);
  }
};
