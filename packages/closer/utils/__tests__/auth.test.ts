import { TRPCClientError } from '@trpc/client';

import {
  login,
  requestPasswordReset,
  setPassword,
  signup,
  userExists,
  walletLogin,
  walletNonce,
} from '../auth';
import { applyInteractionIsHumanFromResponse } from '../interactionSession';
import { trpc } from '../trpc';

jest.mock('../interactionSession', () => ({
  applyInteractionIsHumanFromResponse: jest.fn(),
}));

jest.mock('../trpc', () => ({
  ...jest.requireActual('../trpc'),
  trpc: {
    auth: {
      login: { mutate: jest.fn() },
      userExists: { mutate: jest.fn() },
      walletNonce: { mutate: jest.fn() },
      walletLogin: { mutate: jest.fn() },
      signup: { mutate: jest.fn() },
      requestPasswordReset: { mutate: jest.fn() },
      setPassword: { mutate: jest.fn() },
    },
  },
}));

const auth = trpc.auth as unknown as Record<
  | 'login'
  | 'userExists'
  | 'walletNonce'
  | 'walletLogin'
  | 'signup'
  | 'requestPasswordReset'
  | 'setPassword',
  { mutate: jest.Mock }
>;
const mockedLogin = auth.login.mutate;
const mockedApplyIsHuman = applyInteractionIsHumanFromResponse as jest.Mock;

const user = { _id: 'u1', email: 'ada@example.com', screenname: 'Ada' };
const credentials = {
  email: 'ada@example.com',
  password: 'secret',
  turnstileToken: null,
};

const badRequest = (message: string) =>
  new TRPCClientError(message, {
    result: {
      error: {
        message,
        code: -32600,
        data: { code: 'BAD_REQUEST', httpStatus: 400, zodError: null },
      },
    },
  });

const failureOf = async (call: Promise<unknown>) => {
  try {
    await call;
  } catch (error) {
    return error as Error & {
      response?: { status?: number; data?: { error?: string } };
    };
  }
  throw new Error('expected the call to fail');
};

beforeEach(() => {
  jest.clearAllMocks();
});

describe('login', () => {
  it('calls auth.login, renames user to results and applies isHuman', async () => {
    mockedLogin.mockResolvedValue({
      user,
      access_token: 'a',
      refresh_token: 'r',
      isHuman: true,
    });

    await expect(login(credentials)).resolves.toEqual({
      results: user,
      access_token: 'a',
      refresh_token: 'r',
      isHuman: true,
    });
    expect(mockedLogin).toHaveBeenCalledWith(credentials);
    expect(mockedApplyIsHuman).toHaveBeenCalledWith({
      access_token: 'a',
      refresh_token: 'r',
      isHuman: true,
    });
  });

  it.each(['User not found.', 'Invalid password.'])(
    'turns "%s" into legacy 401',
    async (message) => {
      mockedLogin.mockRejectedValue(badRequest(message));

      const error = await failureOf(login(credentials));
      expect(error.message).toBe(message);
      expect(error.response).toEqual({ status: 401, data: { error: message } });
    },
  );

  it('keeps other failures as their status and text', async () => {
    mockedLogin.mockRejectedValue(badRequest('Missing Turnstile token.'));

    const error = await failureOf(login(credentials));
    expect(error.response).toEqual({
      status: 400,
      data: { error: 'Missing Turnstile token.' },
    });
    expect(mockedApplyIsHuman).not.toHaveBeenCalled();
  });
});

describe('userExists', () => {
  it('calls auth.userExists, a missing email as undefined', async () => {
    auth.userExists.mutate.mockResolvedValue({ doesUserExist: false });

    await expect(userExists(null)).resolves.toEqual({ doesUserExist: false });
    expect(auth.userExists.mutate).toHaveBeenCalledWith({ email: undefined });
  });
});

describe('walletNonce', () => {
  it('calls auth.walletNonce', async () => {
    auth.walletNonce.mutate.mockResolvedValue({ nonce: 'n1' });

    await expect(walletNonce('0xabc')).resolves.toEqual({ nonce: 'n1' });
    expect(auth.walletNonce.mutate).toHaveBeenCalledWith({
      walletAddress: '0xabc',
    });
  });
});

describe('walletLogin', () => {
  const signature = {
    walletAddress: '0xabc',
    signedMessage: '0xsig',
    message: 'Signing in with code n1',
  };

  it('calls auth.walletLogin and renames user to results', async () => {
    auth.walletLogin.mutate.mockResolvedValue({
      user,
      access_token: 'a',
      refresh_token: 'r',
    });

    await expect(walletLogin(signature)).resolves.toEqual({
      results: user,
      access_token: 'a',
      refresh_token: 'r',
    });
    expect(auth.walletLogin.mutate).toHaveBeenCalledWith(signature);
  });

  it('rejects a refused signature in legacy error shape', async () => {
    auth.walletLogin.mutate.mockRejectedValue(
      badRequest('Invalid or expired nonce. Request a new one.'),
    );

    const error = await failureOf(walletLogin(signature));
    expect(error.response).toEqual({
      status: 400,
      data: { error: 'Invalid or expired nonce. Request a new one.' },
    });
  });
});

describe('signup', () => {
  const form = {
    email: 'ada@example.com',
    password: 'secret1',
    screenname: 'Ada',
    slug: 'ada',
    emailConsent: true,
    turnstileToken: 'tt',
  };

  it('calls auth.signup, renames user to results and applies isHuman', async () => {
    auth.signup.mutate.mockResolvedValue({
      user,
      access_token: 'a',
      refresh_token: 'r',
      claimedVillages: ['v1'],
      isHuman: true,
    });

    await expect(signup(form)).resolves.toEqual({
      results: user,
      access_token: 'a',
      refresh_token: 'r',
      claimedVillages: ['v1'],
      isHuman: true,
    });
    expect(auth.signup.mutate).toHaveBeenCalledWith(form);
    expect(mockedApplyIsHuman).toHaveBeenCalledWith(
      expect.objectContaining({ isHuman: true }),
    );
  });

  it('rejects a refused signup in legacy error shape', async () => {
    auth.signup.mutate.mockRejectedValue(badRequest('Email already in use.'));

    const error = await failureOf(signup(form));
    expect(error.response).toEqual({
      status: 400,
      data: { error: 'Email already in use.' },
    });
  });
});

describe('requestPasswordReset', () => {
  it('calls auth.requestPasswordReset with the form', async () => {
    auth.requestPasswordReset.mutate.mockResolvedValue({
      status: 'Password reset email sent.',
    });

    await requestPasswordReset({
      email: 'ada@example.com',
      turnstileToken: 'tt',
    });
    expect(auth.requestPasswordReset.mutate).toHaveBeenCalledWith({
      email: 'ada@example.com',
      turnstileToken: 'tt',
    });
  });
});

describe('setPassword', () => {
  const input = { reset_token: 'rt', password: 'secret1' };

  it('calls auth.setPassword', async () => {
    auth.setPassword.mutate.mockResolvedValue({ status: 'Password reset.' });

    await expect(setPassword(input)).resolves.toEqual({
      status: 'Password reset.',
    });
    expect(auth.setPassword.mutate).toHaveBeenCalledWith(input);
  });
});
