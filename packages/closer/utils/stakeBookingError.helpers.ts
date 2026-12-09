import { utils as ethersUtils } from 'ethers';

import { parseMessageFromError } from './common';
import { parseLaterYearStakeConflictError } from './laterYearStakeConflict.helpers';

const ACCOMMODATION_YEAR_NOT_ACTIVE_PREFIX = 'ACCOMMODATION_YEAR_NOT_ACTIVE:';

export const BOOK_ACCOMMODATION_TX_REVERTED_PREFIX =
  'BOOK_ACCOMMODATION_TX_REVERTED:';

export const BOOK_ACCOMMODATION_EXISTING_CONFLICT_PREFIX =
  'BOOK_ACCOMMODATION_EXISTING_CONFLICT:';

/** The wallet already holds some of these nights on chain; retrying cannot succeed. */
export const isExistingStakeConflictError = (err: unknown): boolean =>
  err instanceof Error &&
  err.message.startsWith(BOOK_ACCOMMODATION_EXISTING_CONFLICT_PREFIX);

export type StakeBookingErrorTranslator = (
  key: string,
  values?: Record<string, string | number | boolean | Date | null | undefined>,
) => string;

const sanitizeIntlPlaceholder = (value: string, maxLen: number): string =>
  value.replace(/[{}]/g, ' ').slice(0, maxLen).trim();

const formatTokensFromWei = (wei: string): string => {
  try {
    const formatted = Number(ethersUtils.formatUnits(wei, 18));
    if (!Number.isFinite(formatted)) return wei;
    return formatted.toFixed(2);
  } catch {
    return wei;
  }
};

const isUserRejectedWalletError = (
  err: unknown,
  messageLower: string,
): boolean => {
  if (
    /user denied|user rejected|rejected the request|reject this request|action_rejected/i.test(
      messageLower,
    )
  ) {
    return true;
  }
  const code = (err as { code?: string | number })?.code;
  if (code === 4001 || code === 'ACTION_REJECTED') {
    return true;
  }
  return false;
};

export function formatStakeBookingErrorEnglish(err: unknown): string {
  const m =
    err && typeof err === 'object' && err !== null && 'message' in err
      ? String((err as { message: unknown }).message)
      : '';
  if (m.startsWith(ACCOMMODATION_YEAR_NOT_ACTIVE_PREFIX)) {
    const year = m.slice(ACCOMMODATION_YEAR_NOT_ACTIVE_PREFIX.length);
    return `Token booking is not enabled on-chain for calendar year ${year}. An admin may need to enable accommodation bookings for that year in the DAO contract.`;
  }
  if (m.startsWith(BOOK_ACCOMMODATION_TX_REVERTED_PREFIX)) {
    return 'The on-chain stake transaction was mined but reverted. No tokens were locked for these nights. Check the transaction in your wallet’s block explorer, or confirm allowance, balance, and that token booking is enabled for this year.';
  }
  if (m.startsWith(BOOK_ACCOMMODATION_EXISTING_CONFLICT_PREFIX)) {
    return 'This wallet already has tokens locked for some of these nights, and the contract allows one lock per night, so staking again will not work. Pay accommodation for this stay in fiat instead, or contact support if that lock is not yours.';
  }
  const laterYearConflict = parseLaterYearStakeConflictError(m);
  if (laterYearConflict) {
    const amount = formatTokensFromWei(laterYearConflict.laterYearStakeWei);
    return `You already have ${amount} $TDF locked on-chain for nights after ${laterYearConflict.bookingYear}. The booking contract cannot stake ${laterYearConflict.bookingYear} nights while a larger amount is locked for a later year. Cancel those later bookings first, then stake these nights again.`;
  }
  return parseMessageFromError(err);
}

export function formatStakeBookingErrorForUi(
  err: unknown,
  t: StakeBookingErrorTranslator,
): string {
  if (err == null) {
    return '';
  }

  const m =
    err && typeof err === 'object' && err !== null && 'message' in err
      ? String((err as { message: unknown }).message)
      : '';
  if (m.startsWith(ACCOMMODATION_YEAR_NOT_ACTIVE_PREFIX)) {
    const year = m.slice(ACCOMMODATION_YEAR_NOT_ACTIVE_PREFIX.length);
    return t('stay_create_token_stake_year_not_active', { year });
  }
  if (m.startsWith(BOOK_ACCOMMODATION_TX_REVERTED_PREFIX)) {
    return t('stay_create_token_stake_tx_reverted');
  }
  if (m.startsWith(BOOK_ACCOMMODATION_EXISTING_CONFLICT_PREFIX)) {
    return t('stay_create_token_stake_existing_conflict');
  }

  const laterYearConflict = parseLaterYearStakeConflictError(m);
  if (laterYearConflict) {
    return t('stay_create_token_stake_later_year_conflict', {
      amount: formatTokensFromWei(laterYearConflict.laterYearStakeWei),
      year: laterYearConflict.bookingYear,
    });
  }

  const raw = parseMessageFromError(
    err as Parameters<typeof parseMessageFromError>[0],
  );
  const lower = raw.toLowerCase();

  if (isUserRejectedWalletError(err, lower)) {
    return t('stay_create_stake_error_user_rejected');
  }

  if (
    lower.includes('exceeds balance') ||
    lower.includes('transfer amount exceeds') ||
    lower.includes('erc20:') ||
    lower.includes('insufficient balance')
  ) {
    return t('error_insufficient_token_balance');
  }

  if (lower.includes('insufficient funds') && lower.includes('gas')) {
    return t('insufficient_celo_for_gas');
  }

  if (raw && raw.trim() && raw !== 'Something went wrong') {
    return t('stay_create_stake_error_detail', {
      message: sanitizeIntlPlaceholder(raw, 400),
    });
  }

  return '';
}

// The status check's own wording: both answers point at "Check again", which only its screen has.
export function formatStakeCheckErrorForUi(
  err: unknown,
  t: StakeBookingErrorTranslator,
): string {
  const raw = parseMessageFromError(
    err as Parameters<typeof parseMessageFromError>[0],
  ).trim();
  const missingNights = /^Missing payments for (.+)$/.exec(raw);
  if (missingNights) {
    return t('stay_stake_missing_nights', {
      nights: sanitizeIntlPlaceholder(missingNights[1], 200),
    });
  }
  if (raw === 'Network Error') return t('stay_stake_no_response');
  return formatStakeBookingErrorForUi(err, t);
}
