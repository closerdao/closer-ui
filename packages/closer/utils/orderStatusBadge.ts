import type { FinanceScheduleRowStatus } from './financeApplicationScheduleHelpers';

type BadgeVariantName =
  | 'default'
  | 'secondary'
  | 'destructive'
  | 'warning'
  | 'outline';

export function financeApplicationStatusBadgeVariant(
  status: string,
): BadgeVariantName {
  switch (status) {
    case 'pending-payment':
      return 'warning';
    case 'paid':
    case 'up-to-date':
    case 'completed':
      return 'default';
    case 'cancelled':
    // The API has answered with either spelling.
    case 'canceled':
    case 'delinquent':
      return 'destructive';
    case 'pending':
      return 'secondary';
    default:
      return 'outline';
  }
}

export function tokenSaleStatusBadgeVariant(status: string): BadgeVariantName {
  switch (status) {
    case 'pending-payment':
      return 'warning';
    case 'paid':
    case 'completed':
      return 'default';
    case 'cancelled':
      return 'destructive';
    case 'matched':
      return 'warning';
    default:
      return 'outline';
  }
}

export function financeApplicationStatusLabelKey(status: string): string {
  const map: Record<string, string> = {
    'pending-payment': 'order_status_pending_payment',
    // A plan is `paid` once its down payment is in; the months may all be open.
    paid: 'order_status_deposit_paid',
    cancelled: 'order_status_cancelled',
    // The API has answered with either spelling.
    canceled: 'order_status_cancelled',
    completed: 'order_status_completed',
    pending: 'order_status_pending',
    delinquent: 'order_status_delinquent',
    'up-to-date': 'order_status_up_to_date',
  };
  return map[status] ?? 'order_status_unknown';
}

export function tokenSaleStatusLabelKey(status: string): string {
  const map: Record<string, string> = {
    'pending-payment': 'order_status_pending_payment',
    paid: 'order_status_paid',
    cancelled: 'order_status_cancelled',
    completed: 'order_status_completed',
    matched: 'order_status_matched',
  };
  return map[status] ?? 'order_status_unknown';
}

export function chargeStatusBadgeVariant(status: string): BadgeVariantName {
  switch (status) {
    case 'token-distributed':
      return 'default';
    case 'refunded':
    case 'pending-refund':
      return 'secondary';
    default:
      return tokenSaleStatusBadgeVariant(status);
  }
}

export function chargeStatusLabelKey(status: string): string {
  const map: Record<string, string> = {
    'token-distributed': 'order_status_tokens_distributed',
    refunded: 'order_status_refunded',
    'pending-refund': 'order_status_pending_refund',
    // The API has answered with either spelling.
    canceled: 'order_status_cancelled',
  };
  return map[status] ?? tokenSaleStatusLabelKey(status);
}

export function paymentScheduleRowStatusLabelKey(
  status: FinanceScheduleRowStatus,
): string {
  const map: Record<FinanceScheduleRowStatus, string> = {
    paid: 'payment_schedule_row_paid',
    pending: 'payment_schedule_row_pending',
    overdue: 'payment_schedule_row_overdue',
  };
  return map[status];
}

export function paymentScheduleRowBadgeVariant(
  status: FinanceScheduleRowStatus,
): BadgeVariantName {
  switch (status) {
    case 'paid':
      return 'default';
    case 'overdue':
      return 'destructive';
    default:
      return 'outline';
  }
}
