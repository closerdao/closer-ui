import { PaymentType } from '../../types';
import { calculateRefundTotal } from '../helpers';

const POLICY = {
  default: 1,
  lastmonth: 0.5,
  lastweek: 0.25,
  lastday: 0.1,
};

const daysFromNow = (days: number) => {
  const date = new Date();
  date.setDate(date.getDate() + days);
  date.setHours(date.getHours() + 1);
  return date;
};

const refund = (days: number, foodVal?: number) =>
  calculateRefundTotal({
    bookingStatus: 'paid',
    fiatPrice: { val: 100, cur: 'EUR' },
    foodFiat: foodVal === undefined ? undefined : { val: foodVal },
    tokenOrCreditPrice: { val: 0 },
    policy: POLICY,
    startDate: daysFromNow(days),
    paymentType: PaymentType.FIAT,
  }).fiat.val;

describe('calculateRefundTotal', () => {
  it.each([
    [31, 100],
    [10, 50],
    [3, 25],
  ])('applies the policy bucket %i days out', (days, expected) => {
    expect(refund(days)).toBe(expected);
  });

  it('refunds food in full and applies the policy to the rest', () => {
    expect(refund(10, 20)).toBe(80 * 0.5 + 20);
    expect(refund(3, 40)).toBe(60 * 0.25 + 40);
  });

  it('refunds nothing for a booking that was never paid', () => {
    const result = calculateRefundTotal({
      bookingStatus: 'pending',
      fiatPrice: { val: 100, cur: 'EUR' },
      foodFiat: { val: 20 },
      tokenOrCreditPrice: { val: 0 },
      policy: POLICY,
      startDate: daysFromNow(10),
    });
    expect(result.fiat.val).toBe(0);
  });
});
