import { FinanceApplication } from '../../types/subscriptions';
import {
  getNextPaymentAmountForFinance,
  getNextPaymentDueDateForFinance,
} from '../financeApplicationScheduleHelpers';

const plan = (
  paymentsScheduled: FinanceApplication['paymentsScheduled'],
): FinanceApplication =>
  ({ _id: 'plan-1', status: 'paid', paymentsScheduled }) as FinanceApplication;

describe('getNextPaymentDueDateForFinance', () => {
  it('is the first month not fully paid, even when its date has passed', () => {
    const next = getNextPaymentDueDateForFinance(
      plan({
        '2020-11': {
          status: 'paid',
          amountPaid: 10,
          paymentDate: '2020-11-01',
        },
        '2020-12': {
          status: 'pending',
          amountPaid: 4,
          paymentDate: '2020-12-01',
        },
        '2099-01': {
          status: 'pending',
          amountPaid: 0,
          paymentDate: '2099-01-01',
        },
      }),
    );

    expect(next).toEqual(new Date('2020-12-01'));
  });

  it('is null when every month is paid or the plan is cancelled', () => {
    const schedule = {
      '2020-11': {
        status: 'paid' as const,
        amountPaid: 10,
        paymentDate: '2020-11-01',
      },
    };
    expect(getNextPaymentDueDateForFinance(plan(schedule))).toBeNull();
    expect(
      getNextPaymentDueDateForFinance({
        ...plan({
          '2099-01': {
            status: 'pending',
            amountPaid: 0,
            paymentDate: '2099-01-01',
          },
        }),
        status: 'canceled',
      }),
    ).toBeNull();
  });
});

describe('getNextPaymentAmountForFinance', () => {
  const schedule = {
    '2020-11': {
      status: 'paid' as const,
      amountPaid: 63.86,
      paymentDate: '2020-11-01',
    },
    '2020-12': {
      status: 'pending' as const,
      amountDue: 63.86,
      amountPaid: 0,
      paymentDate: '2020-12-01',
    },
  };

  it('is the amount the API says is due next, such as the down payment', () => {
    expect(
      getNextPaymentAmountForFinance({
        ...plan(schedule),
        nextAmountDue: 255.46,
      }),
    ).toBe(255.46);
  });

  it("falls back to the next month's scheduled amount without one", () => {
    expect(getNextPaymentAmountForFinance(plan(schedule))).toBe(63.86);
  });

  it('falls back to the monthly payment when the month has no written due', () => {
    expect(
      getNextPaymentAmountForFinance({
        ...plan({
          '2020-12': {
            status: 'pending',
            amountPaid: 0,
            paymentDate: '2020-12-01',
          },
        }),
        monthlyPaymentAmount: 50,
      }),
    ).toBe(50);
  });
});
