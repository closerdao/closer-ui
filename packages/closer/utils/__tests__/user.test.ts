import { TRPCClientError } from '@trpc/client';

import { trpc } from '../trpc';
import {
  deleteAccount,
  linkWallet,
  submitKyc,
  touchActivity,
  unlinkWallet,
  updateEmail,
  updatePhone,
} from '../user';

jest.mock('../trpc', () => ({
  ...jest.requireActual('../trpc'),
  trpc: {
    user: {
      touchActivity: { mutate: jest.fn() },
      linkWallet: { mutate: jest.fn() },
      unlinkWallet: { mutate: jest.fn() },
      submitKyc: { mutate: jest.fn() },
      updateEmail: { mutate: jest.fn() },
      updatePhone: { mutate: jest.fn() },
      deleteAccount: { mutate: jest.fn() },
    },
  },
}));

const user = trpc.user as unknown as Record<
  | 'touchActivity'
  | 'linkWallet'
  | 'unlinkWallet'
  | 'submitKyc'
  | 'updateEmail'
  | 'updatePhone'
  | 'deleteAccount',
  { mutate: jest.Mock }
>;

const ada = { _id: 'u1', email: 'ada@example.com', walletAddress: '0xabc' };

const trpcError = (code: string, httpStatus: number, message: string) =>
  new TRPCClientError(message, {
    result: {
      error: {
        message,
        code: -32600,
        data: { code, httpStatus, zodError: null },
      },
    },
  });

beforeEach(() => {
  jest.clearAllMocks();
});

describe('touchActivity', () => {
  it('calls user.touchActivity', async () => {
    user.touchActivity.mutate.mockResolvedValue({
      status: 'Activity updated',
      lastactive: '2026-10-13T00:00:00.000Z',
    });

    await expect(touchActivity()).resolves.toBeUndefined();
    expect(user.touchActivity.mutate).toHaveBeenCalled();
  });
});

describe('linkWallet', () => {
  const signature = {
    walletAddress: '0xabc',
    signedMessage: '0xsig',
    message: 'Signing in with code n1',
  };

  it('calls user.linkWallet and returns the user', async () => {
    user.linkWallet.mutate.mockResolvedValue(ada);

    await expect(linkWallet(signature)).resolves.toBe(ada);
    expect(user.linkWallet.mutate).toHaveBeenCalledWith(signature);
  });
});

describe('unlinkWallet', () => {
  it('calls user.unlinkWallet and returns the user', async () => {
    user.unlinkWallet.mutate.mockResolvedValue(ada);

    await expect(unlinkWallet({ email: 'ada@example.com' })).resolves.toBe(ada);
    expect(user.unlinkWallet.mutate).toHaveBeenCalledWith({
      email: 'ada@example.com',
    });
  });

  it('rejects a refused unlink in legacy error shape', async () => {
    user.unlinkWallet.mutate.mockRejectedValue(
      trpcError('NOT_FOUND', 404, 'User not found'),
    );

    await expect(unlinkWallet()).rejects.toMatchObject({
      message: 'User not found',
      response: { status: 404, data: { error: 'User not found' } },
    });
    expect(user.unlinkWallet.mutate).toHaveBeenCalledWith({});
  });
});

describe('submitKyc', () => {
  const kyc = {
    legalName: 'Ada Lovelace',
    TIN: undefined,
    address1: '1 Main St',
    address2: '',
    postalCode: '1000',
    city: 'Lisbon',
    state: '',
    country: 'PT',
  };

  it('calls user.submitKyc and returns the user', async () => {
    user.submitKyc.mutate.mockResolvedValue(ada);

    await expect(submitKyc(kyc)).resolves.toBe(ada);
    expect(user.submitKyc.mutate).toHaveBeenCalledWith(kyc);
  });

  it('rejects a refused declaration in legacy error shape', async () => {
    user.submitKyc.mutate.mockRejectedValue(
      trpcError('BAD_REQUEST', 400, 'Country not supported'),
    );

    await expect(submitKyc({ ...kyc, country: 'US' })).rejects.toMatchObject({
      response: { status: 400, data: { error: 'Country not supported' } },
    });
  });
});

describe('updateEmail', () => {
  it('calls user.updateEmail', async () => {
    user.updateEmail.mutate.mockResolvedValue({
      status: 'Email verification sent!',
    });

    await expect(updateEmail('new@example.com')).resolves.toBeUndefined();
    expect(user.updateEmail.mutate).toHaveBeenCalledWith({
      email: 'new@example.com',
    });
  });

  it('rejects a taken email in legacy error shape', async () => {
    user.updateEmail.mutate.mockRejectedValue(
      trpcError('BAD_REQUEST', 400, 'Email already exists.'),
    );

    await expect(updateEmail('new@example.com')).rejects.toMatchObject({
      response: { status: 400, data: { error: 'Email already exists.' } },
    });
  });
});

describe('updatePhone', () => {
  it('calls user.updatePhone', async () => {
    user.updatePhone.mutate.mockResolvedValue({
      status: 'Text verification sent!',
    });

    await expect(updatePhone('+351 900 000 000')).resolves.toBeUndefined();
    expect(user.updatePhone.mutate).toHaveBeenCalledWith({
      phone: '+351 900 000 000',
    });
  });

  it('rejects a failed text as legacy 503', async () => {
    const message =
      'Could not send the verification text. Please try again later.';
    user.updatePhone.mutate.mockRejectedValue(
      trpcError('SERVICE_UNAVAILABLE', 503, message),
    );

    await expect(updatePhone('+351 900 000 000')).rejects.toMatchObject({
      response: { status: 503, data: { error: message } },
    });
  });
});

describe('deleteAccount', () => {
  const body = {
    message:
      'Your account and all associated data have been permanently deleted.',
  };

  it('calls user.deleteAccount', async () => {
    user.deleteAccount.mutate.mockResolvedValue(body);

    await expect(deleteAccount()).resolves.toEqual(body);
    expect(user.deleteAccount.mutate).toHaveBeenCalled();
  });
});
