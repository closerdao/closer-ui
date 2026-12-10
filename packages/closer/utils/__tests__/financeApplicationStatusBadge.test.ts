import {
  financeApplicationStatusBadgeVariant,
  financeApplicationStatusLabelKey,
  paymentScheduleRowBadgeVariant,
  paymentScheduleRowStatusLabelKey,
} from '../orderStatusBadge';

describe('financeApplicationStatusLabelKey', () => {
  it('labels both spellings of a cancelled contract', () => {
    expect(financeApplicationStatusLabelKey('cancelled')).toBe(
      'order_status_cancelled',
    );
    expect(financeApplicationStatusLabelKey('canceled')).toBe(
      'order_status_cancelled',
    );
  });

  it('labels a plan whose down payment is in as deposit paid', () => {
    expect(financeApplicationStatusLabelKey('paid')).toBe(
      'order_status_deposit_paid',
    );
  });

  it('still labels the running statuses', () => {
    expect(financeApplicationStatusLabelKey('pending-payment')).toBe(
      'order_status_pending_payment',
    );
    expect(financeApplicationStatusLabelKey('up-to-date')).toBe(
      'order_status_up_to_date',
    );
  });

  it('falls back to unknown for a status it has never seen', () => {
    expect(financeApplicationStatusLabelKey('exploded')).toBe(
      'order_status_unknown',
    );
  });
});

describe('financeApplicationStatusBadgeVariant', () => {
  it('marks both spellings of a cancelled contract as destructive', () => {
    expect(financeApplicationStatusBadgeVariant('cancelled')).toBe(
      'destructive',
    );
    expect(financeApplicationStatusBadgeVariant('canceled')).toBe(
      'destructive',
    );
  });
});

describe('payment schedule row badge', () => {
  it('labels and colours each month status', () => {
    expect(paymentScheduleRowStatusLabelKey('paid')).toBe(
      'payment_schedule_row_paid',
    );
    expect(paymentScheduleRowStatusLabelKey('pending')).toBe(
      'payment_schedule_row_pending',
    );
    expect(paymentScheduleRowStatusLabelKey('overdue')).toBe(
      'payment_schedule_row_overdue',
    );
    expect(paymentScheduleRowBadgeVariant('paid')).toBe('default');
    expect(paymentScheduleRowBadgeVariant('overdue')).toBe('destructive');
  });

  it('draws a pending month with readable text, not the tinted secondary badge', () => {
    expect(paymentScheduleRowBadgeVariant('pending')).toBe('outline');
  });
});
