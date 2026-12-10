import { FinanceApplication } from '../../types/subscriptions';
import {
  getFinanceOverdueSince,
  getFinanceScheduleRowStatus,
  getNextPaymentAmountForFinance,
  getNextPaymentDueDateForFinance,
  isFinanceDepositDue,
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

describe('getFinanceScheduleRowStatus', () => {
  // Local dates, as the page shows each due date in the viewer's calendar.
  const today = new Date(2026, 11, 9, 0, 30);
  const row = (paymentDate: Date | null, status: 'paid' | 'pending') => ({
    month: '2026-12',
    status,
    paymentDate,
  });

  it('is overdue for an open month dated before today', () => {
    expect(
      getFinanceScheduleRowStatus(
        plan({}),
        row(new Date(2026, 11, 8, 23, 59), 'pending'),
        today,
      ),
    ).toBe('overdue');
  });

  it('is pending on the due day itself and after it', () => {
    expect(
      getFinanceScheduleRowStatus(
        plan({}),
        row(new Date(2026, 11, 9, 0, 0), 'pending'),
        today,
      ),
    ).toBe('pending');
    expect(
      getFinanceScheduleRowStatus(
        plan({}),
        row(new Date(2027, 0, 1), 'pending'),
        today,
      ),
    ).toBe('pending');
  });

  it('is paid for a paid month, and never overdue on a cancelled plan', () => {
    const late = new Date(2026, 10, 1);
    expect(
      getFinanceScheduleRowStatus(plan({}), row(late, 'paid'), today),
    ).toBe('paid');
    expect(
      getFinanceScheduleRowStatus(
        { ...plan({}), status: 'cancelled' },
        row(late, 'pending'),
        today,
      ),
    ).toBe('pending');
  });
});

describe('getFinanceOverdueSince', () => {
  const today = new Date(2026, 11, 9);
  const schedule = {
    '2026-11': {
      status: 'paid' as const,
      amountPaid: 63.86,
      paymentDate: new Date(2026, 10, 1).toISOString(),
    },
    '2026-12': {
      status: 'pending' as const,
      amountPaid: 20,
      paymentDate: new Date(2026, 11, 1).toISOString(),
    },
    '2027-01': {
      status: 'pending' as const,
      amountPaid: 0,
      paymentDate: new Date(2027, 0, 1).toISOString(),
    },
  };

  it('is the date of the first month not fully paid once it has passed', () => {
    expect(getFinanceOverdueSince(plan(schedule), today)).toEqual(
      new Date(2026, 11, 1),
    );
  });

  it('is null while the first open month is not yet due', () => {
    expect(
      getFinanceOverdueSince(plan(schedule), new Date(2026, 10, 20)),
    ).toBeNull();
  });
});

describe('isFinanceDepositDue', () => {
  it('follows the down payment the API says is outstanding', () => {
    expect(
      isFinanceDepositDue({
        ...plan({}),
        status: 'pending-payment',
        outstandingDownPayment: 255.46,
      }),
    ).toBe(true);
    expect(
      isFinanceDepositDue({ ...plan({}), outstandingDownPayment: 0 }),
    ).toBe(false);
  });

  it('falls back to the plan status, and is false once cancelled', () => {
    expect(
      isFinanceDepositDue({ ...plan({}), status: 'pending-payment' }),
    ).toBe(true);
    expect(isFinanceDepositDue(plan({}))).toBe(false);
    expect(
      isFinanceDepositDue({
        ...plan({}),
        status: 'cancelled',
        outstandingDownPayment: 255.46,
      }),
    ).toBe(false);
  });
});
