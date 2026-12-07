import { TRPCClientError } from '@trpc/client';

import { trpcMock } from '../../test/trpcMock';
import { parseMessageFromError } from '../common';
import {
  confirmStayTokenPayment,
  quoteStayTokenPayment,
  stakeStayTokens,
} from '../stays.api';

jest.mock('../trpc', () => require('../../test/trpcMock').mockTrpcModule());

const stay = trpcMock.stay;
const payMutate = stay.payWithTokens.mutate;
const stakeMutate = stay.stakeTokens.mutate;

const booking = { _id: 'stay_1' };

describe('token checkout over tRPC', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('quotes without a txHash', async () => {
    const quote = { fiatAmount: 80, currency: 'EUR' };
    payMutate.mockResolvedValue(quote);

    await expect(quoteStayTokenPayment('stay_1')).resolves.toBe(quote);
    expect(payMutate).toHaveBeenCalledWith({ id: 'stay_1' });
  });

  it('confirms with the txHash', async () => {
    const result = { booking, verified: true };
    payMutate.mockResolvedValue(result);

    await expect(confirmStayTokenPayment('stay_1', '0xabc')).resolves.toBe(
      result,
    );
    expect(payMutate).toHaveBeenCalledWith({ id: 'stay_1', txHash: '0xabc' });
  });

  it('surfaces the unverified message for the page retry', async () => {
    const message = 'Transaction could not be verified for this stay.';
    payMutate.mockRejectedValue(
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

    const error = await confirmStayTokenPayment('stay_1', '0xabc').catch(
      (e: unknown) => e,
    );
    expect(parseMessageFromError(error)).toBe(message);
  });
});

describe('token stake', () => {
  beforeEach(() => jest.clearAllMocks());

  it('stakes through the procedure on tRPC', async () => {
    const result = { booking, verified: true };
    stakeMutate.mockResolvedValue(result);

    await expect(stakeStayTokens('stay_1', '0xabc')).resolves.toBe(result);
    await stakeStayTokens('stay_1', '', { syncBookingAlreadyOnChain: true });

    expect(stakeMutate.mock.calls).toEqual([
      [{ id: 'stay_1', transactionId: '0xabc' }],
      [{ id: 'stay_1', syncBookingAlreadyOnChain: true }],
    ]);
  });
});
