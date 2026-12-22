import { TRPCClientError } from '@trpc/client';

import { trpcMock } from '../../test/trpcMock';
import type { SubscriptionPlan } from '../../types/subscriptions';
import { syncSubscriptionPlansWithStripe } from '../subscriptionPlansSync';

jest.mock('../trpc', () => require('../../test/trpcMock').mockTrpcModule());

const syncPlans = trpcMock.subscription.syncPlans.mutate;

const plan = (overrides: Partial<SubscriptionPlan> = {}): SubscriptionPlan =>
  ({
    slug: 'wanderer',
    title: 'Wanderer',
    description: 'A plan',
    price: 30,
    tier: 1,
    available: true,
    tiersAvailable: false,
    perks: '',
    billingPeriod: 'month',
    ...overrides,
  }) as SubscriptionPlan;

const trpcFailure = (message: string) =>
  new TRPCClientError(message, {
    result: {
      error: {
        message,
        code: -32603,
        data: { code: 'INTERNAL_SERVER_ERROR', httpStatus: 500 },
      },
    },
  });

beforeEach(() => {
  syncPlans.mockReset();
});

describe('syncSubscriptionPlansWithStripe', () => {
  it('retries without a priceId Stripe cannot find, and keeps the new one', async () => {
    const missing = 'price_1PLO0OE9CDXOM807SZXbUUEm';
    syncPlans
      .mockRejectedValueOnce(
        trpcFailure(
          `Stripe price "${missing}" was not found on the Stripe connected account.`,
        ),
      )
      .mockResolvedValueOnce({
        elements: [plan({ priceId: 'price_new', productId: 'prod_existing' })],
      });

    const result = await syncSubscriptionPlansWithStripe(
      [plan({ priceId: missing, productId: 'prod_existing' })],
      'EUR',
    );

    expect(syncPlans).toHaveBeenCalledTimes(2);
    expect(syncPlans.mock.calls[0][0].elements[0].priceId).toBe(missing);
    // The stale price is dropped on retry; the product it lives on is not.
    expect(syncPlans.mock.calls[1][0].elements[0].priceId).toBeUndefined();
    expect(syncPlans.mock.calls[1][0].elements[0].productId).toBe(
      'prod_existing',
    );
    expect(result[0].priceId).toBe('price_new');
  });

  it('drops a missing productId as well as the price', async () => {
    syncPlans
      .mockRejectedValueOnce(trpcFailure('No such product: prod_gone'))
      .mockResolvedValueOnce({ elements: [plan({ priceId: 'price_new' })] });

    await syncSubscriptionPlansWithStripe(
      [plan({ priceId: 'price_ok', productId: 'prod_gone' })],
      'EUR',
    );

    expect(syncPlans.mock.calls[1][0].elements[0].productId).toBeUndefined();
    expect(syncPlans.mock.calls[1][0].elements[0].priceId).toBe('price_ok');
  });

  it('drops every price of a list the sync does not know', async () => {
    syncPlans
      .mockRejectedValueOnce(
        trpcFailure(
          'Each of these was not found on the Stripe connected account: price price_a of plan "wanderer", price price_b of plan "wanderer".',
        ),
      )
      .mockResolvedValueOnce({
        elements: [plan({ priceId: 'price_new', productId: 'prod_ok' })],
      });

    const result = await syncSubscriptionPlansWithStripe(
      [plan({ priceId: 'price_a, price_b', productId: 'prod_ok' })],
      'EUR',
    );

    expect(syncPlans).toHaveBeenCalledTimes(2);
    expect(syncPlans.mock.calls[1][0].elements[0].priceId).toBeUndefined();
    expect(syncPlans.mock.calls[1][0].elements[0].productId).toBe('prod_ok');
    expect(result[0].priceId).toBe('price_new');
  });

  it('keeps the prices of a list that were not named', async () => {
    syncPlans
      .mockRejectedValueOnce(trpcFailure('No such price: price_a'))
      .mockResolvedValueOnce({ elements: [] });

    const result = await syncSubscriptionPlansWithStripe(
      [plan({ priceId: 'price_a,price_b' })],
      'EUR',
    );

    expect(syncPlans.mock.calls[1][0].elements[0].priceId).toBe('price_b');
    expect(result[0].priceId).toBe('price_b');
  });

  it('never returns a stale id when the response omits the plan', async () => {
    const missing = 'price_stale';
    syncPlans
      .mockRejectedValueOnce(trpcFailure(`No such price: ${missing}`))
      .mockResolvedValueOnce({ elements: [] });

    const result = await syncSubscriptionPlansWithStripe(
      [plan({ priceId: missing })],
      'EUR',
    );

    expect(result[0].priceId).toBe('');
  });

  it('does not retry on unrelated errors', async () => {
    syncPlans.mockRejectedValue(trpcFailure('Invalid API key provided'));

    await expect(
      syncSubscriptionPlansWithStripe([plan({ priceId: 'price_ok' })], 'EUR'),
    ).rejects.toThrow('Invalid API key provided');
    expect(syncPlans).toHaveBeenCalledTimes(1);
  });

  it('gives up when the same id keeps coming back as missing', async () => {
    syncPlans.mockRejectedValue(trpcFailure('No such price: price_stale'));

    await expect(
      syncSubscriptionPlansWithStripe(
        [plan({ priceId: 'price_stale' })],
        'EUR',
      ),
    ).rejects.toThrow('No such price: price_stale');
    expect(syncPlans).toHaveBeenCalledTimes(2);
  });

  it('retries without a stale couponId and merges the synced coupon', async () => {
    const missingCoupon = 'coupon_stale';
    syncPlans
      .mockRejectedValueOnce(trpcFailure(`No such coupon: ${missingCoupon}`))
      .mockResolvedValueOnce({
        elements: [
          plan({
            priceId: 'price_new',
            productId: 'prod_new',
            couponId: 'coupon_new',
            firstMonthFree: true,
          }),
        ],
      });

    const result = await syncSubscriptionPlansWithStripe(
      [
        plan({
          priceId: 'price_ok',
          productId: 'prod_new',
          couponId: missingCoupon,
          firstMonthFree: true,
        }),
      ],
      'EUR',
    );

    expect(syncPlans.mock.calls[1][0].elements[0].couponId).toBeUndefined();
    expect(syncPlans.mock.calls[1][0].elements[0].firstMonthFree).toBe(true);
    expect(result[0].couponId).toBe('coupon_new');
  });

  it('sends firstMonthFree and couponId in sync payload', async () => {
    syncPlans.mockResolvedValueOnce({
      elements: [
        plan({
          priceId: 'price_new',
          couponId: 'coupon_new',
          firstMonthFree: true,
        }),
      ],
    });

    await syncSubscriptionPlansWithStripe(
      [plan({ firstMonthFree: true, couponId: 'coupon_old' })],
      'EUR',
    );

    expect(syncPlans.mock.calls[0][0].elements[0]).toEqual(
      expect.objectContaining({
        firstMonthFree: true,
        couponId: 'coupon_old',
      }),
    );
  });
});

describe('wire: group 13.0c', () => {
  const stored = plan({
    emoji: '🌱',
    priceId: 'price_old',
    productId: 'prod_1',
    monthlyCredits: 2,
    firstMonthFree: true,
  });
  const payload = {
    currency: 'eur',
    elements: [
      {
        slug: 'wanderer',
        title: 'Wanderer',
        emoji: '🌱',
        description: 'A plan',
        priceId: 'price_old',
        productId: 'prod_1',
        couponId: undefined,
        firstMonthFree: true,
        tier: 1,
        monthlyCredits: 2,
        price: 30,
        available: true,
        tiersAvailable: false,
        perks: '',
        billingPeriod: 'month',
      },
    ],
  };
  const synced = [
    { slug: 'wanderer', priceId: 'price_new', productId: 'prod_1' },
  ];
  it('subscription.syncPlans gets the whole payload', async () => {
    syncPlans.mockResolvedValue({ elements: synced });
    const result = await syncSubscriptionPlansWithStripe([stored], 'EUR');
    expect(syncPlans.mock.calls).toEqual([[payload]]);
    expect(result[0].priceId).toBe('price_new');
  });

  it('retries without an id Stripe does not know, as on the old API', async () => {
    syncPlans
      .mockRejectedValueOnce(trpcFailure("No such price: 'price_old'"))
      .mockResolvedValueOnce({ elements: synced });
    await syncSubscriptionPlansWithStripe([stored], 'EUR');
    expect(syncPlans.mock.calls[1][0].elements[0].priceId).toBeUndefined();
  });

  it('another failure surfaces with its text', async () => {
    syncPlans.mockRejectedValue(
      trpcFailure('Must be admin to perform this action.'),
    );
    await expect(
      syncSubscriptionPlansWithStripe([stored], 'EUR'),
    ).rejects.toThrow('Must be admin to perform this action.');
  });
});
