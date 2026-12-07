import type { Stay } from '../../types/stay';
import {
  checkCreditsAvailability,
  getCreditsBalance,
  getStayAccommodationTokenTotal,
  getStayTokenPricePerNight,
} from '../stays.api';
import { trpc } from '../trpc';

jest.mock('../trpc', () => ({
  ...jest.requireActual('../trpc'),
  trpc: {
    credit: {
      availability: { mutate: jest.fn() },
      balance: { query: jest.fn() },
    },
  },
}));

const credit = trpc.credit as unknown as {
  availability: { mutate: jest.Mock };
  balance: { query: jest.Mock };
};

const baseStay = (overrides: Partial<Stay> = {}): Stay =>
  ({
    _id: 'stay_1',
    status: 'draft',
    listing: 'listing_1',
    start: '2026-09-12',
    end: '2026-09-18',
    duration: 6,
    adults: 1,
    children: 0,
    rentalToken: { val: 6, cur: 'TDF' },
    priceLock: {
      dailyRentalToken: { val: 1, cur: 'TDF' },
    },
    createdBy: 'user_1',
    created: '2026-05-01',
    updated: '2026-05-01',
    ...overrides,
  }) as Stay;

describe('stays credits helpers', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('getStayTokenPricePerNight prefers dailyRentalToken', () => {
    expect(getStayTokenPricePerNight(baseStay())).toBe(1);
  });

  it('getStayTokenPricePerNight derives from accommodation total and nights', () => {
    const stay = baseStay({
      priceLock: undefined,
      rentalToken: { val: 6, cur: 'TDF' },
    });
    expect(getStayTokenPricePerNight(stay)).toBe(1);
  });

  it('checkCreditsAvailability posts stay start and token amounts', async () => {
    credit.availability.mutate.mockResolvedValue(true);
    const stay = baseStay();

    await expect(
      checkCreditsAvailability({
        startDate: stay.start,
        creditsAmount: getStayAccommodationTokenTotal(stay),
        minCreditsAmount: getStayTokenPricePerNight(stay),
      }),
    ).resolves.toBe(true);

    expect(credit.availability.mutate).toHaveBeenCalledWith({
      startDate: new Date(stay.start).toISOString(),
      creditsAmount: 6,
      minCreditsAmount: 1,
    });
  });

  it('checkCreditsAvailability returns false on error', async () => {
    credit.availability.mutate.mockRejectedValue(new Error('network'));
    await expect(
      checkCreditsAvailability({
        startDate: '2026-09-12',
        creditsAmount: 6,
        minCreditsAmount: 1,
      }),
    ).resolves.toBe(false);
  });

  it('getCreditsBalance parses numeric results', async () => {
    credit.balance.query.mockResolvedValue(4.34);
    await expect(getCreditsBalance()).resolves.toBe(4.34);
  });
});
