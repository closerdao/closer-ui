import { TRPCClientError } from '@trpc/client';

import { parseMessageFromError } from '../common';
import {
  cancelSubscription,
  changeSubscriptionPlan,
  resumeSubscription,
} from '../subscriptionActions';
import {
  fetchCustomerPortalUrl,
  fetchIntroEligibility,
  postCancelSubscription,
  postSubscription,
  postSubscriptionValidation,
} from '../subscriptions';
import { trpc } from '../trpc';

jest.mock('../trpc', () => ({
  ...jest.requireActual('../trpc'),
  trpc: {
    subscription: {
      introEligibility: { query: jest.fn() },
      cancel: { mutate: jest.fn() },
      create: { mutate: jest.fn() },
      validate: { mutate: jest.fn() },
      change: { mutate: jest.fn() },
      resume: { mutate: jest.fn() },
      customerPortal: { query: jest.fn() },
    },
  },
}));

const subscription = trpc.subscription as unknown as {
  introEligibility: { query: jest.Mock };
  customerPortal: { query: jest.Mock };
} & Record<
  'cancel' | 'create' | 'validate' | 'change' | 'resume',
  { mutate: jest.Mock }
>;

const checkout = {
  email: 'm@x.io',
  paymentMethod: 'pm_1',
  priceId: 'price_1',
  monthlyCredits: 2,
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

beforeEach(() => jest.clearAllMocks());

describe('with tRPC on', () => {
  it('reads intro eligibility from the procedure', async () => {
    subscription.introEligibility.query.mockResolvedValue({
      eligibleForIntro: true,
    });
    await expect(fetchIntroEligibility()).resolves.toBe(true);
  });

  it('cancels through the procedure with the legacy body shape', async () => {
    subscription.cancel.mutate.mockResolvedValue({
      subscription: { plan: 'p' },
    });
    await expect(postCancelSubscription(true)).resolves.toEqual({
      results: { subscription: { plan: 'p' } },
    });
    expect(subscription.cancel.mutate).toHaveBeenCalledWith({
      atPeriodEnd: true,
    });
  });

  it('rethrows a cancel failure with the legacy error text', async () => {
    const message =
      'Only cancelling at the end of the billing period is supported.';
    subscription.cancel.mutate.mockRejectedValue(badRequest(message));
    const error = await cancelSubscription(false).catch((e) => e);
    expect(parseMessageFromError(error)).toBe(message);
    expect(error.response.status).toBe(400);
  });

  it('runs the checkout through the procedures', async () => {
    subscription.create.mutate.mockResolvedValue({
      status: 'requires_action',
      subscription: 'sub_1',
      clientSecret: 'cs_1',
    });
    subscription.validate.mutate.mockResolvedValue({ status: 'succeeded' });
    await expect(postSubscription(checkout)).resolves.toEqual({
      status: 'requires_action',
      subscription: 'sub_1',
      clientSecret: 'cs_1',
    });
    await expect(
      postSubscriptionValidation({ subscriptionId: 'sub_1' }),
    ).resolves.toEqual({ status: 'succeeded' });
    expect(subscription.create.mutate).toHaveBeenCalledWith(checkout);
    expect(subscription.validate.mutate).toHaveBeenCalledWith({
      subscriptionId: 'sub_1',
    });
  });

  it('rethrows a checkout failure with the legacy error text', async () => {
    subscription.create.mutate.mockRejectedValue(
      badRequest('Your card was declined.'),
    );
    const error = await postSubscription(checkout).catch((e) => e);
    expect(parseMessageFromError(error)).toBe('Your card was declined.');
    expect(error.response.status).toBe(400);
  });

  it('changes and resumes with the legacy body shape', async () => {
    subscription.change.mutate.mockResolvedValue({
      subscriptionId: 'sub_1',
      subscription: { plan: 'p' },
    });
    subscription.resume.mutate.mockResolvedValue({
      subscription: { plan: 'p' },
    });
    await expect(changeSubscriptionPlan('price_2')).resolves.toEqual({
      results: { subscriptionId: 'sub_1', subscription: { plan: 'p' } },
    });
    await expect(resumeSubscription()).resolves.toEqual({
      results: { subscription: { plan: 'p' } },
    });
    expect(subscription.change.mutate).toHaveBeenCalledWith({
      priceId: 'price_2',
    });
    expect(subscription.resume.mutate).toHaveBeenCalledWith({});
  });

  it('reads the portal url from the procedure', async () => {
    subscription.customerPortal.query.mockResolvedValue({
      sessionUrl: 'https://portal',
    });
    await expect(fetchCustomerPortalUrl('m@x.io')).resolves.toBe(
      'https://portal',
    );
    expect(subscription.customerPortal.query).toHaveBeenCalledWith();
  });
});
