import { TRPCClientError } from '@trpc/client';

import {
  countCharges,
  fetchAffiliateCharges,
  fetchStoreCharges,
  listCharges,
  recordAffiliatePayout,
  removeCharge,
  sumCharges,
} from '../charges';
import { parseMessageFromError } from '../common';
import { trpc } from '../trpc';

jest.mock('../trpc', () => ({
  ...jest.requireActual('../trpc'),
  trpc: {
    charge: {
      list: { query: jest.fn() },
      count: { query: jest.fn() },
      sum: { query: jest.fn() },
      affiliate: { query: jest.fn() },
      remove: { mutate: jest.fn() },
      recordPayout: { mutate: jest.fn() },
    },
  },
}));

const charge = trpc.charge as unknown as Record<
  string,
  { query?: jest.Mock; mutate?: jest.Mock }
>;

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

describe('on tRPC', () => {
  it('turns the where into typed filters', async () => {
    charge.list.query!.mockResolvedValue([{ _id: 'c1' }]);
    const res = await listCharges(
      {
        date: { $gte: new Date('2026-01-01T00:00:00Z'), $lte: '2026-02-01' },
        method: { $in: ['cash', 'bank-transfer'] },
        status: { $in: ['paid', 'refunded'] },
        type: 'subscription',
        linkedObjectType: 'Booking',
        linkedObjectId: 'b1',
        'meta.productType': 'lesson',
        productId: { $in: ['p1'] },
      },
      { limit: 7, page: 2, sortBy: '-date' },
    );
    expect(res).toEqual({ data: { results: [{ _id: 'c1' }] } });
    expect(charge.list.query).toHaveBeenCalledWith({
      dateFrom: '2026-01-01T00:00:00.000Z',
      dateTo: '2026-02-01',
      methods: ['cash', 'bank-transfer'],
      statuses: ['paid', 'refunded'],
      types: ['subscription'],
      linkedObjectType: 'Booking',
      linkedObjectId: 'b1',
      productType: 'lesson',
      productIds: ['p1'],
      limit: 7,
      page: 2,
      sortBy: '-date',
    });
  });

  it('maps the exclusions', async () => {
    charge.sum.query!.mockResolvedValue(42);
    const res = await sumCharges('amount.event.val', {
      status: { $ne: 'refunded' },
      type: { $nin: ['tokenSale', 'subscription'] },
    });
    expect(res).toEqual({ data: { results: 42 } });
    expect(charge.sum.query).toHaveBeenCalledWith({
      field: 'amount.event.val',
      excludeStatuses: ['refunded'],
      excludeTypes: ['tokenSale', 'subscription'],
    });
  });

  it('counts and removes through the procedures', async () => {
    charge.count.query!.mockResolvedValue(9);
    charge.remove.mutate!.mockResolvedValue({ deleted: true });
    await expect(countCharges({ type: { $ne: 'x' } })).resolves.toEqual({
      data: { results: 9 },
    });
    expect(charge.count.query).toHaveBeenCalledWith({ excludeTypes: ['x'] });
    await removeCharge('c1');
    expect(charge.remove.mutate).toHaveBeenCalledWith({ id: 'c1' });
  });

  it('keeps legacy error text for a refused sum', async () => {
    charge.sum.query!.mockRejectedValue(
      badRequest('No permissions to read field.'),
    );
    const error = await sumCharges('meta.stripeConnectFee', {}).catch((e) => e);
    expect(parseMessageFromError(error)).toBe('No permissions to read field.');
  });

  it('lets the store read resolve empty on a failed read', async () => {
    charge.list.query!.mockRejectedValue(badRequest('nope'));
    await expect(
      fetchStoreCharges({}, { where: { type: 'product' }, limit: 10 }),
    ).resolves.toBeUndefined();
    charge.list.query!.mockResolvedValue([{ _id: 'c1' }]);
    await expect(
      fetchStoreCharges({}, { where: { type: 'product' } }),
    ).resolves.toEqual([{ _id: 'c1' }]);
  });

  it('reads the affiliate ledger and records the payout', async () => {
    const ledger = { affiliateData: [], payoutData: [] };
    charge.affiliate.query!.mockResolvedValue(ledger);
    charge.recordPayout.mutate!.mockResolvedValue({ _id: 'c2' });
    await expect(fetchAffiliateCharges()).resolves.toBe(ledger);
    await recordAffiliatePayout('u1', 12);
    expect(charge.recordPayout.mutate).toHaveBeenCalledWith({
      amount: 12,
      userId: 'u1',
    });
  });
});
