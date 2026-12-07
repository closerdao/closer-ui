import { TRPCClientError } from '@trpc/client';

import {
  applyForFinance,
  cancelFinance,
  confirmTokenDistribution,
  distributeFinanced,
  fetchTokenGraph,
  fetchTokenStats,
  postBankTransferApplication,
} from '../token.api';
import { trpc } from '../trpc';

jest.mock('../trpc', () => ({
  ...jest.requireActual('../trpc'),
  trpc: {
    token: {
      stats: { query: jest.fn() },
      graph: { query: jest.fn() },
      applyForFinance: { mutate: jest.fn() },
      cancelFinance: { mutate: jest.fn() },
      distributeFinanced: { mutate: jest.fn() },
      bankTransferApplication: { mutate: jest.fn() },
      confirmDistribution: { mutate: jest.fn() },
    },
  },
}));

const token = trpc.token as unknown as Record<
  string,
  { mutate: jest.Mock; query: jest.Mock }
>;

const application = {
  tokensToFinance: 10,
  totalToPayInFiat: 2500,
  iban: 'PT50000201231234567890154',
  durationInMonths: 24,
  monthlyPaymentAmount: 93.75,
  downPaymentAmount: 250,
  aprPercent: 0,
  isCitizenApplication: true,
  why: 'to live here',
};

const plan = { _id: 'f1', userId: 'u1', status: 'canceled' };

const badRequest = new TRPCClientError(
  'Cannot distribute more tokens than accrued',
  {
    result: {
      error: {
        message: 'Cannot distribute more tokens than accrued',
        code: -32600,
        data: { code: 'BAD_REQUEST', httpStatus: 400, zodError: null },
      },
    },
  },
);

beforeEach(() => {
  jest.clearAllMocks();
});

describe('on tRPC', () => {
  it('applyForFinance sends only the fields the procedure reads', async () => {
    token.applyForFinance.mutate.mockResolvedValue({
      status: 'success',
      memoCode: 'AB12',
    });
    await expect(applyForFinance(application)).resolves.toEqual({
      status: 'success',
      memoCode: 'AB12',
    });
    expect(token.applyForFinance.mutate).toHaveBeenCalledWith({
      tokensToFinance: 10,
      totalToPayInFiat: 2500,
      iban: 'PT50000201231234567890154',
      durationInMonths: 24,
      monthlyPaymentAmount: 93.75,
      isCitizenApplication: true,
      why: 'to live here',
    });
  });

  it('cancelFinance resolves the plan', async () => {
    token.cancelFinance.mutate.mockResolvedValue(plan);
    await expect(cancelFinance('f1', 'changed my mind')).resolves.toBe(plan);
    expect(token.cancelFinance.mutate).toHaveBeenCalledWith({
      id: 'f1',
      reason: 'changed my mind',
    });
  });

  it('distributeFinanced resolves the plan', async () => {
    token.distributeFinanced.mutate.mockResolvedValue(plan);
    await expect(
      distributeFinanced('f1', { amount: 2, txHash: '0xabc' }),
    ).resolves.toBe(plan);
    expect(token.distributeFinanced.mutate).toHaveBeenCalledWith({
      id: 'f1',
      amount: 2,
      txHash: '0xabc',
    });
  });

  it('rejects with the legacy error text', async () => {
    token.distributeFinanced.mutate.mockRejectedValue(badRequest);
    await expect(
      distributeFinanced('f1', { amount: 99, txHash: '0xabc' }),
    ).rejects.toMatchObject({
      response: {
        status: 400,
        data: { error: 'Cannot distribute more tokens than accrued' },
      },
    });
  });
});

describe('fetchTokenStats', () => {
  const stats = {
    tokenHolders: 300,
    tokenPrice: 0.5,
    currentSupply: 7000,
    lastUpdated: '2026-01-01T00:00:00.000Z',
  };

  beforeEach(() => jest.clearAllMocks());

  it('calls token.stats', async () => {
    token.stats.query.mockResolvedValue(stats);
    expect(await fetchTokenStats()).toEqual(stats);
  });
});

describe('fetchTokenGraph', () => {
  const graph = {
    data: [{ date: '2026-01-03', supply: 7000, tokenPrice: 262.4 }],
  };

  beforeEach(() => jest.clearAllMocks());

  it('calls token.graph', async () => {
    token.graph.query.mockResolvedValue(graph);
    expect(await fetchTokenGraph()).toEqual(graph);
  });

  it('rejects when token.graph fails', async () => {
    token.graph.query.mockRejectedValue(badRequest);
    await expect(fetchTokenGraph()).rejects.toBeDefined();
  });
});

describe('sales routes', () => {
  const bank = {
    ibanNumber: 'PT50000201231234567890154',
    totalFiat: 100,
    userId: 'u1',
    tokens: '4',
    saleId: 's1',
  };
  const distribution = { saleId: 's1', txHash: '0xabc' };

  beforeEach(() => jest.clearAllMocks());

  it('calls both procedures', async () => {
    token.bankTransferApplication.mutate.mockResolvedValue({
      status: 'success',
      memoCode: 'M1',
    });
    token.confirmDistribution.mutate.mockResolvedValue({ status: 'success' });
    await expect(postBankTransferApplication(bank)).resolves.toEqual({
      status: 'success',
      memoCode: 'M1',
    });
    await expect(confirmTokenDistribution(distribution)).resolves.toBe(true);
    expect(token.bankTransferApplication.mutate).toHaveBeenCalledWith(bank);
    expect(token.confirmDistribution.mutate).toHaveBeenCalledWith(distribution);
  });

  it('rejects a distribution with the message the error panel shows', async () => {
    const message =
      'This sale belongs to an active Safe proposal. Sync the automatic distribution instead.';
    token.confirmDistribution.mutate.mockRejectedValue(
      new TRPCClientError(message, {
        result: {
          error: {
            message,
            code: -32600,
            data: { code: 'CONFLICT', httpStatus: 409, zodError: null },
          },
        },
      }),
    );
    const error = await confirmTokenDistribution(distribution).catch((e) => e);
    expect(error.message).toBe(message);
    expect(error.response).toEqual({ status: 409, data: { error: message } });
  });
});
