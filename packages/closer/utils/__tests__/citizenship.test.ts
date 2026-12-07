import { TRPCClientError } from '@trpc/client';

import { trpcMock } from '../../test/trpcMock';
import {
  fetchHasStayedMinDuration,
  fetchIsVouched,
  removeVouchForUser,
  submitCitizenApplication,
  updateVouchForUser,
  vouchForUser,
} from '../citizenship';
import { parseMessageFromError } from '../common';

jest.mock('../trpc', () => require('../../test/trpcMock').mockTrpcModule());

const citizenship = trpcMock.citizenship;

const user = { _id: 'u1', vouched: [{ vouchedBy: 'me', message: 'hi' }] };
const stayed = {
  hasStayedForMinDuration: true,
  totalNights: 21,
  minStayDuration: 14,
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

beforeEach(() => {
  jest.clearAllMocks();
});

describe('citizenship', () => {
  it('submits the application', async () => {
    citizenship.submitApplication.mutate.mockResolvedValue({
      status: 'success',
    });

    await expect(submitCitizenApplication()).resolves.toEqual({
      status: 'success',
    });

    expect(citizenship.submitApplication.mutate).toHaveBeenCalledWith();
  });

  it('rejects a refused application as a 400 with the refusal text', async () => {
    citizenship.submitApplication.mutate.mockRejectedValue(
      badRequest('User is not vouched'),
    );

    const error = await submitCitizenApplication().catch((e) => e);

    expect(error.response).toEqual({
      status: 400,
      data: { error: 'User is not vouched' },
    });
    expect(parseMessageFromError(error)).toBe('User is not vouched');
  });

  it('runs both checks', async () => {
    citizenship.hasStayedMinDuration.query.mockResolvedValue(stayed);
    citizenship.isVouched.query.mockResolvedValue({ isVouched: false });

    await expect(fetchHasStayedMinDuration()).resolves.toEqual(stayed);
    await expect(fetchIsVouched()).resolves.toEqual({ isVouched: false });
  });

  it('wraps each vouch result in legacy `{ results: { user } }`', async () => {
    citizenship.vouch.mutate.mockResolvedValue({ user });
    citizenship.updateVouch.mutate.mockResolvedValue({ user });
    citizenship.removeVouch.mutate.mockResolvedValue({ user });

    await expect(vouchForUser('u1', 'hi')).resolves.toEqual({
      results: { user },
    });
    await expect(updateVouchForUser('u1', 'hello')).resolves.toEqual({
      results: { user },
    });
    await expect(removeVouchForUser('u1')).resolves.toEqual({
      results: { user },
    });

    expect(citizenship.vouch.mutate).toHaveBeenCalledWith({
      userId: 'u1',
      message: 'hi',
    });
    expect(citizenship.updateVouch.mutate).toHaveBeenCalledWith({
      userId: 'u1',
      message: 'hello',
    });
    expect(citizenship.removeVouch.mutate).toHaveBeenCalledWith({
      userId: 'u1',
    });
  });

  it('rejects a refused vouch with the refusal text', async () => {
    citizenship.vouch.mutate.mockRejectedValue(
      badRequest('You have already vouched for this user'),
    );

    const error = await vouchForUser('u1', 'hi').catch((e) => e);

    expect(parseMessageFromError(error)).toBe(
      'You have already vouched for this user',
    );
  });
});
