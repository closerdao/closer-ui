import {
  awardCreditsBatch,
  claimOnboardingCredits,
  fetchCreditsAvailability,
  fetchCreditsBalance,
  fetchReferralCredits,
} from '../credits';
import { trpc } from '../trpc';

jest.mock('../trpc', () => ({
  ...jest.requireActual('../trpc'),
  trpc: {
    credit: {
      balance: { query: jest.fn() },
      availability: { mutate: jest.fn() },
      claimOnboarding: { mutate: jest.fn() },
      awardBatch: { mutate: jest.fn() },
      list: { query: jest.fn() },
    },
  },
}));

const credit = trpc.credit as unknown as Record<
  string,
  Record<string, jest.Mock>
>;

beforeEach(() => jest.clearAllMocks());

describe('with tRPC on', () => {
  it('calls each procedure', async () => {
    credit.balance.query.mockResolvedValue(9);
    credit.availability.mutate.mockResolvedValue(true);
    credit.claimOnboarding.mutate.mockResolvedValue({ alreadyClaimed: true });
    credit.awardBatch.mutate.mockResolvedValue([]);

    await expect(fetchCreditsBalance({ cache: false })).resolves.toBe(9);
    await expect(
      fetchCreditsAvailability({
        startDate: new Date('2036-01-31T00:00:00.000Z'),
        creditsAmount: 2,
        minCreditsAmount: 1,
      }),
    ).resolves.toBe(true);
    expect(credit.availability.mutate).toHaveBeenCalledWith({
      startDate: '2036-01-31T00:00:00.000Z',
      creditsAmount: 2,
      minCreditsAmount: 1,
    });
    await claimOnboardingCredits({ step: 's1', response: {} });
    expect(credit.claimOnboarding.mutate).toHaveBeenCalledWith({
      step: 's1',
      response: {},
    });
    const batch = { users: ['a@b.c'], amount: 2, reason: 'r' };
    await expect(awardCreditsBatch(batch)).resolves.toBeUndefined();
    expect(credit.awardBatch.mutate).toHaveBeenCalledWith(batch);
  });

  it('lists referral credits as named filters and skips unreadable rows', async () => {
    credit.list.query.mockResolvedValue([{}, { amount: 2 }]);
    await expect(
      fetchReferralCredits('u1', { from: '2026-11-01', to: '2026-11-30' }),
    ).resolves.toEqual([{ amount: 2 }]);
    expect(credit.list.query).toHaveBeenCalledWith({
      userId: 'u1',
      source: 'referral',
      createdFrom: '2026-11-01',
      createdTo: '2026-11-30',
    });
    await fetchReferralCredits('u1');
    expect(credit.list.query).toHaveBeenLastCalledWith({
      userId: 'u1',
      source: 'referral',
    });
  });
});
