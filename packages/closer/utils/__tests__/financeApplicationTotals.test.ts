import { FinanceApplication } from '../../types/subscriptions';
import {
  getFinanceRepaymentProgress,
  getFinanceTotalRepayable,
} from '../financeApplicationTotals';

const buildApplication = (
  overrides: Partial<FinanceApplication> = {},
): FinanceApplication =>
  ({
    _id: 'app-1',
    userId: 'user-1',
    status: 'up-to-date',
    iban: 'PT50000201231234567890154',
    tokensToFinance: 20,
    totalToPayInFiat: 6718.22,
    monthlyPaymentAmount: 100,
    downPaymentAmount: 671.82,
    charges: [],
    ...overrides,
  }) as FinanceApplication;

const scheduleOf = (months: number, amountDue?: number) =>
  Object.fromEntries(
    Array.from({ length: months }, (_, i) => [
      `2026-${String(i + 1).padStart(2, '0')}`,
      {
        status: 'pending' as const,
        amountDue,
        amountPaid: 0,
        paymentDate: `2026-${String(i + 1).padStart(2, '0')}-01`,
      },
    ]),
  );

describe('getFinanceTotalRepayable', () => {
  it('prefers the figure stamped on the contract', () => {
    const application = buildApplication({
      pricingContext: { totalRepayable: 7200.5 },
      paymentsScheduled: scheduleOf(60, 100),
    });

    expect(getFinanceTotalRepayable(application)).toBe(7200.5);
  });

  it("takes the contract total, the server's paid-off target, for contracts without one", () => {
    const application = buildApplication({
      downPaymentAmount: 255.46,
      monthlyPaymentAmount: 63.86,
      // 255.46 + 36 x 63.86 = 2554.42, 18 cents off the contract total.
      paymentsScheduled: scheduleOf(36, 63.86),
      totalToPayInFiat: 2554.6,
    });

    expect(getFinanceTotalRepayable(application)).toBe(2554.6);
  });

  it('ignores a stamped value that is absent or not a positive number', () => {
    const application = buildApplication({
      pricingContext: { totalRepayable: 0 },
      paymentsScheduled: {},
    });

    expect(getFinanceTotalRepayable(application)).toBe(6718.22);
  });

  it('returns zero for a missing application', () => {
    expect(getFinanceTotalRepayable(null)).toBe(0);
  });
});

describe('getFinanceRepaymentProgress', () => {
  it('reports the paid share of the contract', () => {
    expect(getFinanceRepaymentProgress(250, 1000)).toBe(0.25);
  });

  it('clamps an overpaid contract to a full bar', () => {
    expect(getFinanceRepaymentProgress(1200, 1000)).toBe(1);
  });

  it('reports nothing when the contract total is unknown', () => {
    expect(getFinanceRepaymentProgress(100, 0)).toBe(0);
  });
});
