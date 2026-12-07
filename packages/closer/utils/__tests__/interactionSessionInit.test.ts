import { TRPCClientError } from '@trpc/client';

import { INTERACTION_SESSION_LOCAL_STORAGE_KEY } from '../../constants';
import { trpcMock } from '../../test/trpcMock';
import { plainTrpc } from '../trpcBase';

jest.mock('../trpcBase', () =>
  require('../../test/trpcMock').mockTrpcBaseModule(),
);

// test/jest.mocks.tsx stubs it for every suite.
const { ensureInteractionSession } = jest.requireActual(
  '../interactionSession',
);

const encode = (obj: unknown) =>
  Buffer.from(JSON.stringify(obj)).toString('base64url');
const sessionKey = `${encode({ alg: 'HS256' })}.${encode({
  typ: 'interaction',
  exp: Math.floor(Date.now() / 1000) + 3600,
})}.sig`;

const storedKey = () =>
  localStorage.getItem(INTERACTION_SESSION_LOCAL_STORAGE_KEY);

beforeEach(() => {
  jest.clearAllMocks();
  localStorage.clear();
});

describe('ensureInteractionSession', () => {
  it('calls interaction.init on the plain client and stores the key', async () => {
    trpcMock.interaction.init.mutate.mockResolvedValue({
      sessionkey: sessionKey,
    });

    await ensureInteractionSession();

    // No headers: the trpc client's own headers wait for this call.
    expect(plainTrpc).toHaveBeenCalledWith();
    expect(trpcMock.interaction.init.mutate).toHaveBeenCalledWith(
      expect.objectContaining({ screen: expect.any(String) }),
    );
    expect(storedKey()).toBe(sessionKey);
  });

  it('calls interaction.init with no legacy API URL', async () => {
    trpcMock.interaction.init.mutate.mockResolvedValue({
      sessionkey: sessionKey,
    });
    const apiUrl = process.env.NEXT_PUBLIC_API_URL;
    delete process.env.NEXT_PUBLIC_API_URL;
    try {
      let ensure: () => Promise<void> = async () => {};
      jest.isolateModules(() => {
        ensure = jest.requireActual(
          '../interactionSession',
        ).ensureInteractionSession;
      });
      await ensure();
    } finally {
      process.env.NEXT_PUBLIC_API_URL = apiUrl;
    }

    expect(trpcMock.interaction.init.mutate).toHaveBeenCalled();
    expect(storedKey()).toBe(sessionKey);
  });

  it('logs a tRPC rate limit as the legacy 429', async () => {
    const message = 'Too many requests, please try again in 60 s.';
    trpcMock.interaction.init.mutate.mockRejectedValue(
      new TRPCClientError(message, {
        result: {
          error: {
            message,
            code: -32029,
            data: {
              code: 'TOO_MANY_REQUESTS',
              httpStatus: 429,
              zodError: null,
            },
          },
        },
      }),
    );
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});

    await ensureInteractionSession();

    expect(warn).toHaveBeenCalledWith(
      'Interaction session init rate limited (429).',
      '',
    );
    expect(storedKey()).toBeNull();
    warn.mockRestore();
  });
});
