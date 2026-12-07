import { FinanceApplication } from '../types/subscriptions';

/** The API has answered with either spelling, so both have to be recognised. */
const CANCELLED_STATUSES = ['cancelled', 'canceled'];

/**
 * Contracts that are already closed cannot be cancelled again.
 */
const NON_CANCELLABLE_STATUSES = [...CANCELLED_STATUSES, 'completed'];

// `null` where the plan came without `totalPaid` (from `list` or an older API).
export interface FinanceCancellationSummary {
  /** Everything the member has paid on this contract so far. */
  totalPaid: number | null;
  /** Down payment agreed on the contract — forfeited on cancellation. */
  depositAmount: number;
  isDepositPaid: boolean;
  /** Paid amount, minus the forfeited deposit, that converts into tokens. */
  amountToConvert: number | null;
  /** Tokens that amount buys, pro-rated over the financed part of the contract. */
  estimatedTokens: number | null;
}

export function isFinanceDepositPaid(
  application: FinanceApplication | null | undefined,
): boolean {
  if (!application) return false;
  if (Number(application.downPaymentAmount || 0) <= 0) return false;
  return (
    application.isDownPaymentMade === true ||
    (application.status !== 'pending-payment' &&
      application.status !== 'pending')
  );
}

export function isFinanceApplicationCancelled(
  application: FinanceApplication | null | undefined,
): boolean {
  if (!application) return false;
  return CANCELLED_STATUSES.includes(application.status);
}

export function canCancelFinanceApplication(
  application: FinanceApplication | null | undefined,
): boolean {
  if (!application) return false;
  return !NON_CANCELLABLE_STATUSES.includes(application.status);
}

export function getFinanceCancellationSummary(
  application: FinanceApplication | null | undefined,
): FinanceCancellationSummary {
  const totalPaid = application?.totalPaid ?? null;
  const depositAmount = Number(application?.downPaymentAmount || 0);
  const isDepositPaid = isFinanceDepositPaid(application);
  if (totalPaid === null) {
    return {
      totalPaid,
      depositAmount,
      isDepositPaid,
      amountToConvert: null,
      estimatedTokens: null,
    };
  }
  // The deposit is one of the paid charges, so it has to come off the total
  // before the rest can be converted — but never more than what was paid.
  const forfeitedDeposit = isDepositPaid
    ? Math.min(depositAmount, totalPaid)
    : 0;
  const amountToConvert = Math.max(totalPaid - forfeitedDeposit, 0);

  const contractFiat = Number(application?.totalToPayInFiat || 0);
  const contractTokens = Number(application?.tokensToFinance || 0);
  const financedFiat = Math.max(contractFiat - depositAmount, 0);
  const estimatedTokens =
    financedFiat > 0 && contractTokens > 0
      ? Number(
          (
            (Math.min(amountToConvert, financedFiat) / financedFiat) *
            contractTokens
          ).toFixed(6),
        )
      : 0;

  return {
    totalPaid,
    depositAmount,
    isDepositPaid,
    amountToConvert,
    estimatedTokens,
  };
}
