import { TRPCClientError } from '@trpc/client';

import { trpcMock } from '../../test/trpcMock';
import { refreshSession, revokeSession } from '../authSession';
import { plainTrpc } from '../trpcBase';

jest.mock('../trpcBase', () =>
  require('../../test/trpcMock').mockTrpcBaseModule(),
);

const user = { _id: 'u1', email: 'ada@example.com' };

beforeEach(() => {
  jest.clearAllMocks();
});

afterEach(() => {
  jest.useRealTimers();
});

describe('refreshSession', () => {
  it('calls auth.refresh on the plain client and renames user to results', async () => {
    trpcMock.auth.refresh.mutate.mockResolvedValue({
      user,
      access_token: 'a2',
      refresh_token: 'r2',
    });

    await expect(refreshSession('r1')).resolves.toEqual({
      results: user,
      access_token: 'a2',
      refresh_token: 'r2',
    });
    // No headers: legacy sent neither the access token nor the interaction session.
    expect(plainTrpc).toHaveBeenCalledWith();
    expect(trpcMock.auth.refresh.mutate).toHaveBeenCalledWith({
      refresh_token: 'r1',
    });
  });

  it('rejects a refused refresh in legacy 401 shape', async () => {
    trpcMock.auth.refresh.mutate.mockRejectedValue(
      new TRPCClientError('jwt expired', {
        result: {
          error: {
            message: 'jwt expired',
            code: -32001,
            data: { code: 'UNAUTHORIZED', httpStatus: 401, zodError: null },
          },
        },
      }),
    );

    await expect(refreshSession('r1')).rejects.toMatchObject({
      message: 'jwt expired',
      response: { status: 401, data: { error: 'jwt expired' } },
    });
  });
});

describe('revokeSession', () => {
  it('calls auth.logout on the plain client with an abort signal', async () => {
    trpcMock.auth.logout.mutate.mockResolvedValue({
      status: 'Logged out',
      revoked: true,
    });

    await expect(revokeSession('r1')).resolves.toBeUndefined();
    expect(plainTrpc).toHaveBeenCalledWith();
    expect(trpcMock.auth.logout.mutate).toHaveBeenCalledWith(
      { refresh_token: 'r1' },
      { signal: expect.any(AbortSignal) },
    );
  });

  it('aborts the tRPC logout after 5 s, as legacy timed out', async () => {
    jest.useFakeTimers();
    trpcMock.auth.logout.mutate.mockImplementation(
      (_input, { signal }: { signal: AbortSignal }) =>
        new Promise((_resolve, reject) =>
          signal.addEventListener('abort', () => reject(new Error('aborted'))),
        ),
    );

    const pending = revokeSession('r1');
    jest.advanceTimersByTime(5000);
    await expect(pending).rejects.toThrow('aborted');
  });
});
