import { FinanceApplication } from '../types/subscriptions';
import { roundFiat } from './tokenFinancing';

/**
 * Everything the contract obliges the member to pay: the figure stamped on
 * `pricingContext.totalRepayable`, else the contract total, which is what the
 * server treats as paid off.
 */
export function getFinanceTotalRepayable(
  application: FinanceApplication | null | undefined,
): number {
  if (!application) {
    return 0;
  }

  const stamped = Number(application.pricingContext?.totalRepayable);
  if (Number.isFinite(stamped) && stamped > 0) {
    return roundFiat(stamped);
  }

  return roundFiat(Number(application.totalToPayInFiat) || 0);
}

/**
 * Share of the contract already settled, clamped to 0–1 so a contract that
 * has been overpaid does not render a bar past its own track.
 */
export function getFinanceRepaymentProgress(
  totalPaid: number,
  totalRepayable: number,
): number {
  if (!(totalRepayable > 0)) {
    return 0;
  }
  return Math.min(Math.max(totalPaid / totalRepayable, 0), 1);
}
