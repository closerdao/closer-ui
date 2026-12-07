import {
  createToconlineExpense,
  fetchIncomeEntries,
  fetchSubscriptionPayments,
} from '../incomeTracking';
import { trpc } from '../trpc';

jest.mock('../trpc', () => ({
  ...jest.requireActual('../trpc'),
  trpc: {
    incomeTracking: { entries: { query: jest.fn() } },
    toconline: { createExpense: { mutate: jest.fn() } },
    stripeData: { subscriptionPayments: { query: jest.fn() } },
  },
}));

const entries = (
  trpc.incomeTracking as unknown as { entries: { query: jest.Mock } }
).entries.query;
const createExpense = (
  trpc.toconline as unknown as { createExpense: { mutate: jest.Mock } }
).createExpense.mutate;

const input = {
  from: '2026-09-01',
  to: '2026-09-30',
  page: 1,
  limit: 50,
  toconlineDocumentType: 'FR',
};

beforeEach(() => jest.clearAllMocks());

describe('on tRPC', () => {
  it('reads combined entries through the procedure', async () => {
    entries.mockResolvedValue({ entries: [], total: 0 });
    await expect(fetchIncomeEntries(input)).resolves.toEqual({
      entries: [],
      total: 0,
    });
    expect(entries).toHaveBeenCalledWith(input);
  });

  it('creates the expense through the procedure', async () => {
    createExpense.mockResolvedValue({ result: 'ok' });
    await createToconlineExpense({ description: 'x' });
    expect(createExpense).toHaveBeenCalledWith({
      expenseData: { description: 'x' },
    });
  });
});

describe('fetchSubscriptionPayments', () => {
  const subscriptionPayments = (
    trpc.stripeData as unknown as {
      subscriptionPayments: { query: jest.Mock };
    }
  ).subscriptionPayments.query;
  const range = {
    start: new Date('2026-09-01T00:00:00.000Z'),
    end: new Date('2026-09-30T23:59:59.999Z'),
  };
  const payments = [{ id: 'in_1', amount: 10 }];

  it('queries the procedure with the dates as ISO strings', async () => {
    subscriptionPayments.mockResolvedValue(payments);

    await expect(fetchSubscriptionPayments(range)).resolves.toEqual(payments);

    expect(subscriptionPayments.mock.calls).toEqual([
      [{ start: '2026-09-01T00:00:00.000Z', end: '2026-09-30T23:59:59.999Z' }],
    ]);
  });

  it('rejects when the procedure fails, so the dashboard keeps its catch', async () => {
    subscriptionPayments.mockRejectedValue(new Error('boom'));

    await expect(fetchSubscriptionPayments(range)).rejects.toThrow('boom');
  });
});
