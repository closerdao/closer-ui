import { FinanceApplication } from '../../types/subscriptions';
import { getNextPaymentDueDateForFinance } from '../financeApplicationScheduleHelpers';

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
