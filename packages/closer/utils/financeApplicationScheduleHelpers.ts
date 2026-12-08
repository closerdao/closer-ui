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
  if (application.status === 'pending-payment') {
    return { kind: 'deposit' };
  }
  const schedule = getFinanceScheduleRows(application.paymentsScheduled);
  const startOfToday = new Date();
  startOfToday.setHours(0, 0, 0, 0);
  const overduePending = schedule.filter(
    (row) =>
      row.status === 'pending' &&
      row.paymentDate &&
      !Number.isNaN(row.paymentDate.getTime()) &&
      row.paymentDate < startOfToday,
  );
  if (overduePending.length > 0) {
    const dueDate = overduePending.reduce((earliest, row) => {
      const d = row.paymentDate!;
      return d < earliest ? d : earliest;
    }, overduePending[0].paymentDate!);
    return { kind: 'overdue', dueDate };
  }
  const next = getNextPaymentDueDateForFinance(application);
  if (next && !Number.isNaN(next.getTime())) {
    return { kind: 'next', date: next };
  }
  return { kind: 'none' };
}
