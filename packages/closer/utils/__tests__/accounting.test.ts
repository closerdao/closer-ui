import { TRPCClientError } from '@trpc/client';

import { trpcMock } from '../../test/trpcMock';
import { requestTokenTransactions } from '../accounting';
import { parseMessageFromError } from '../common';

jest.mock('../trpc', () => require('../../test/trpcMock').mockTrpcModule());

const mutate = trpcMock.accounting.requestTokenTransactions.mutate;

beforeEach(() => jest.clearAllMocks());

describe('requestTokenTransactions', () => {
  it('calls the procedure', async () => {
    mutate.mockResolvedValue({ status: 'token transactions sent' });
    await requestTokenTransactions('2025');
    expect(mutate).toHaveBeenCalledWith({ year: '2025' });
  });

  it('rethrows a tRPC failure with the legacy error text', async () => {
    const message = 'No token transaction files available to send.';
    mutate.mockRejectedValue(
      new TRPCClientError(message, {
        result: {
          error: {
            message,
            code: -32600,
            data: { code: 'BAD_REQUEST', httpStatus: 400, zodError: null },
          },
        },
      }),
    );
    const error = await requestTokenTransactions('2025').catch((e) => e);
    expect(parseMessageFromError(error)).toBe(message);
  });
});
