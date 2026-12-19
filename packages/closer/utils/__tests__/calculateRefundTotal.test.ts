import { PaymentType } from '../../types';
import { calculateRefundTotal } from '../helpers';

const POLICY = {
  default: 1,
  lastmonth: 0.5,
  lastweek: 0.25,
  lastday: 0.1,
};

const EUR = (val: number) => ({ val, cur: 'EUR' });

const daysFromNow = (days: number) => {
  const date = new Date();
  date.setDate(date.getDate() + days);
  date.setHours(date.getHours() + 1);
  return date;
};

const refund = (days: number, { total = 100, food = 0, adjustment = 0 } = {}) =>
  calculateRefundTotal({
    bookingStatus: 'paid',
    fiatPrice: EUR(total),
    lines: {
      accommodation: EUR(100 - food),
      food: EUR(food),
      adjustment: { ...EUR(adjustment), requested: adjustment },
    },
    tokenOrCreditPrice: { val: 0 },
    policy: POLICY,
    startDate: daysFromNow(days),
    paymentType: PaymentType.FIAT,
  }).fiat.val;

describe('calculateRefundTotal', () => {
  it.each([
    [31, 100],
    [30, 50],
    [10, 50],
    [7, 25],
    [3, 25],
    [1, 10],
    [0, 10],
  ])('applies the policy bucket %i days out', (days, expected) => {
    expect(refund(days)).toBe(expected);
  });

  it('refunds food in full and applies the policy to the rest', () => {
    expect(refund(10, { food: 20 })).toBe(80 * 0.5 + 20);
    expect(refund(3, { food: 40 })).toBe(60 * 0.25 + 40);
  });

  it('scales the food refund by a negative adjustment, as the server does', () => {
    expect(refund(10, { total: 80, food: 20, adjustment: -20 })).toBe(48);
  });

  it('refunds nothing for a booking that was never paid', () => {
    const result = calculateRefundTotal({
      bookingStatus: 'pending',
      fiatPrice: EUR(100),
      lines: { food: EUR(20) },
      tokenOrCreditPrice: { val: 0 },
      policy: POLICY,
      startDate: daysFromNow(10),
    });
    expect(result.fiat.val).toBe(0);
  });
});
