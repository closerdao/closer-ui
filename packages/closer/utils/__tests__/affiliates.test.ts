import { TRPCClientError } from '@trpc/client';

import { trpcMock } from '../../test/trpcMock';
import {
  approveAffiliate,
  removeAffiliate,
  submitAffiliateApplication,
} from '../affiliates';
import { parseMessageFromError } from '../common';

jest.mock('../trpc', () => require('../../test/trpcMock').mockTrpcModule());

const affiliate = trpcMock.affiliate;

const result = { userId: 'u1', affiliate: null, affiliateApplication: {} };
const answers = { reason: 'I host retreats', program: 'affiliate' };

beforeEach(() => {
  jest.clearAllMocks();
});

describe('affiliates', () => {
  it('calls the three procedures', async () => {
    affiliate.submitApplication.mutate.mockResolvedValue(result);
    affiliate.approve.mutate.mockResolvedValue(result);
    affiliate.remove.mutate.mockResolvedValue(result);

    await expect(submitAffiliateApplication(answers)).resolves.toBe(result);
    await expect(approveAffiliate('u1')).resolves.toBe(result);
    await expect(removeAffiliate('u1')).resolves.toBe(result);

    expect(affiliate.submitApplication.mutate).toHaveBeenCalledWith(answers);
    expect(affiliate.approve.mutate).toHaveBeenCalledWith({ userId: 'u1' });
    expect(affiliate.remove.mutate).toHaveBeenCalledWith({ userId: 'u1' });
  });

  it('rejects a refusal with its text', async () => {
    const message = 'You are already part of the affiliate program';
    affiliate.submitApplication.mutate.mockRejectedValue(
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

    const error = await submitAffiliateApplication(answers).catch((e) => e);

    expect(parseMessageFromError(error)).toBe(message);
  });
});
