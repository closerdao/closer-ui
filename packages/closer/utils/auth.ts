import type { User } from '../contexts/auth/types';
import { applyInteractionIsHumanFromResponse } from './interactionSession';
import { throwApiError, toApiError, trpc } from './trpc';

type LoginInput = Parameters<typeof trpc.auth.login.mutate>[0];
// Form fields past the procedure's input go through; the API strips them.
export type SignupInput = Parameters<typeof trpc.auth.signup.mutate>[0] &
  Record<string, unknown>;
export type WalletSignature = Parameters<
  typeof trpc.auth.walletLogin.mutate
>[0];

export type LoginResult = {
  results: User;
  access_token: string;
  refresh_token: string;
  isHuman?: true;
  warning?: string;
};

// Legacy answered these with 401, which the login form replaces with its own message.
const LEGACY_401_LOGIN_ERRORS = ['User not found.', 'Invalid password.'];

const toLoginError = (error: unknown) => {
  const apiError = toApiError(error) as Error & {
    response?: { status?: number };
  };
  if (apiError.response && LEGACY_401_LOGIN_ERRORS.includes(apiError.message)) {
    apiError.response.status = 401;
  }
  return apiError;
};

// An email (or slug) and password, or a Google ID token.
export const login = async (input: LoginInput): Promise<LoginResult> => {
  const { user, ...session } = await trpc.auth.login
    .mutate(input)
    .catch((error) => {
      throw toLoginError(error);
    });
  // tRPC skips the axios response interceptor that does this.
  applyInteractionIsHumanFromResponse(session);
  return { ...session, results: user as unknown as User };
};

export const userExists = async (
  email: string | null | undefined,
): Promise<{ doesUserExist: boolean }> => {
  return trpc.auth.userExists
    .mutate({ email: email ?? undefined })
    .catch(throwApiError);
};

// The nonce to sign as `Signing in with code <nonce>`.
export const walletNonce = async (
  walletAddress: string,
): Promise<{ nonce: string }> => {
  return trpc.auth.walletNonce.mutate({ walletAddress }).catch(throwApiError);
};

// A session for the wallet that signed walletNonce's nonce.
export const walletLogin = async (
  input: WalletSignature,
): Promise<Omit<LoginResult, 'isHuman' | 'warning'>> => {
  const { user, ...session } = await trpc.auth.walletLogin
    .mutate(input)
    .catch(throwApiError);
  return { ...session, results: user as unknown as User };
};

export type SignupResult = {
  results: User;
  access_token: string;
  refresh_token: string;
  claimedVillages: string[];
  isHuman?: true;
};

// A password or Google account, or an invite's signup_token.
export const signup = async (input: SignupInput): Promise<SignupResult> => {
  const { user, ...session } = await trpc.auth.signup
    .mutate(input)
    .catch(throwApiError);
  // tRPC skips the axios response interceptor that does this.
  applyInteractionIsHumanFromResponse(session);
  return { ...session, results: user as unknown as User };
};

// The procedure takes only the email.
export const requestPasswordReset = async (input: {
  email: string;
  turnstileToken?: string | null;
}): Promise<{ status: string }> => {
  return trpc.auth.requestPasswordReset.mutate(input).catch(throwApiError);
};

// A reset link's token and the new password.
export const setPassword = async (input: {
  reset_token: string;
  password: string;
}): Promise<{ status: string }> => {
  return trpc.auth.setPassword.mutate(input).catch(throwApiError);
};
