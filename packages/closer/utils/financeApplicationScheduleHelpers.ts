import { FinanceApplication } from '../types/subscriptions';
import {
  getFinancedMonthlyAmountDue,
  getScheduleMonthAmountDue,
} from './financeApplicationMonthlyDue';
import { isFinanceApplicationCancelled } from './financeCancellation';

export type FinanceScheduleRow = {
  month: string;
  status: 'pending' | 'paid';
  amountDue?: number;
  amountPaid?: number;
  paymentDate: Date | null;
};

export function getFinanceScheduleRows(
  paymentsScheduled: FinanceApplication['paymentsScheduled'],
): FinanceScheduleRow[] {
  return Object.entries(paymentsScheduled || {})
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([month, value]) => ({
      month,
      status: value.status,
      amountDue: value.amountDue,
      amountPaid: value.amountPaid,
      paymentDate: value.paymentDate ? new Date(value.paymentDate) : null,
    }));
}

export function getNextPaymentDueDateForFinance(
  application: FinanceApplication,
): Date | null {
  if (isFinanceApplicationCancelled(application)) {
    return null;
  }
  // An overdue month is still the next one due: the API fills months in order.
  const firstUnpaid = getFinanceScheduleRows(
    application.paymentsScheduled,
  ).find((row) => row.status !== 'paid' && row.paymentDate);
  return firstUnpaid?.paymentDate ?? null;
}

// The API's amount due next, down payment first; the next month's scheduled amount when it sent none.
export function getNextPaymentAmountForFinance(
  application: FinanceApplication,
): number {
  if (typeof application.nextAmountDue === 'number') {
    return application.nextAmountDue;
  }
  const rows = getFinanceScheduleRows(application.paymentsScheduled);
  return getScheduleMonthAmountDue(
    rows.find((row) => row.status !== 'paid' && row.paymentDate),
    getFinancedMonthlyAmountDue(application, rows.length),
  );
}

export type FinanceScheduleRowStatus = 'paid' | 'pending' | 'overdue';

// Due dates are instants shown in the viewer's calendar, so a month is late from the local midnight after it.
export function getFinanceScheduleRowStatus(
  application: FinanceApplication,
  row: FinanceScheduleRow,
  today: Date = new Date(),
): FinanceScheduleRowStatus {
  if (row.status === 'paid') {
    return 'paid';
  }
  const startOfToday = new Date(today);
  startOfToday.setHours(0, 0, 0, 0);
  return !isFinanceApplicationCancelled(application) &&
    row.paymentDate &&
    row.paymentDate < startOfToday
    ? 'overdue'
    : 'pending';
}

export function getFinanceOverdueSince(
  application: FinanceApplication,
  today: Date = new Date(),
): Date | null {
  const firstUnpaid = getFinanceScheduleRows(
    application.paymentsScheduled,
  ).find((row) => row.status !== 'paid' && row.paymentDate);
  return firstUnpaid &&
    getFinanceScheduleRowStatus(application, firstUnpaid, today) === 'overdue'
    ? firstUnpaid.paymentDate
    : null;
}

// The down payment is due on signing, not on the first month's date.
export function isFinanceDepositDue(application: FinanceApplication): boolean {
  if (isFinanceApplicationCancelled(application)) {
    return false;
  }
  return typeof application.outstandingDownPayment === 'number'
    ? application.outstandingDownPayment > 0
    : application.status === 'pending-payment';
}

export type FinanceMenuHighlight =
  | { kind: 'deposit' }
  | { kind: 'overdue'; dueDate: Date }
  | { kind: 'next'; date: Date }
  | { kind: 'none' };

export function getFinanceMenuHighlight(
  application: FinanceApplication,
): FinanceMenuHighlight {
  if (isFinanceApplicationCancelled(application)) {
    return { kind: 'none' };
  }
  if (isFinanceDepositDue(application)) {
    return { kind: 'deposit' };
  }
  const overdueSince = getFinanceOverdueSince(application);
  if (overdueSince) {
    return { kind: 'overdue', dueDate: overdueSince };
  }
  const next = getNextPaymentDueDateForFinance(application);
  if (next && !Number.isNaN(next.getTime())) {
    return { kind: 'next', date: next };
  }
  return { kind: 'none' };
}
