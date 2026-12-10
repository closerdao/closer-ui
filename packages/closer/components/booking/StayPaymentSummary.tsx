import type { ReactNode } from 'react';

import { useTranslations } from 'next-intl';

import type { Stay, StayMoney } from '../../types/stay';
import {
  formatStakeNights,
  formatStayMoney,
  hasLiveModificationPayment,
  splitStayAdjustment,
} from '../../utils/stays.api';
import StayVatSummary from '../StayVatSummary';
import { StayAccommodationDiscountSummary } from './stayAccommodationDiscountSummary';

const hasValue = (money?: StayMoney | null): money is StayMoney =>
  Boolean(money && money.val > 0);

const Row = ({
  label,
  children,
  className = '',
}: {
  label: ReactNode;
  children: ReactNode;
  className?: string;
}) => (
  <div className={`flex justify-between gap-2 ${className}`}>
    <span>{label}</span>
    <span className="tabular-nums shrink-0">{children}</span>
  </div>
);

/** Every amount the guest sees on the payment page, read off the stay as the API returned it. */
export function StayPaymentSummary({
  stay,
  fiatOwed,
  fiatCur,
}: {
  stay: Stay;
  fiatOwed: number;
  fiatCur: string;
}) {
  const t = useTranslations();
  const lock = stay.priceLock;
  const lines = lock?.lines;
  const adjustment = splitStayAdjustment(lines?.adjustment);
  const fiat = stay.fiatTarget ?? lock?.total;
  const tokens = stay.tokensTarget ?? lock?.appliedTokens;
  const credits = stay.creditsTarget ?? lock?.appliedCredits;
  const totals = [fiat, tokens, credits].filter(hasValue);
  const newTotal = stay.pendingModification?.quote?.priceLockPreview?.total;
  const change: StayMoney | null =
    hasLiveModificationPayment(stay) && newTotal && fiat
      ? { val: newTotal.val - fiat.val, cur: fiatCur }
      : null;

  return (
    <div className="flex flex-col gap-1.5 text-xs text-gray-700">
      {lines && (
        <>
          {(hasValue(lines.accommodation) ||
            !(hasValue(tokens) || hasValue(credits))) && (
            <Row label={t('stay_create_line_accommodation')}>
              {formatStayMoney(lines.accommodation)}
            </Row>
          )}
          {lock && <StayAccommodationDiscountSummary priceLock={lock} />}
          {hasValue(tokens) && (
            <Row label={t('stay_payment_summary_tokens_portion')}>
              {formatStayMoney(tokens)}
            </Row>
          )}
          {hasValue(credits) && (
            <Row label={t('stay_payment_summary_credits_portion')}>
              {formatStayMoney(credits)}
            </Row>
          )}
          {(['utility', 'food', 'event'] as const).map(
            (key) =>
              hasValue(lines[key]) && (
                <Row key={key} label={t(`stay_create_line_${key}`)}>
                  {formatStayMoney(lines[key])}
                </Row>
              ),
          )}
          {adjustment.unstakedNights && (
            <Row
              label={t('stay_line_unstaked_nights', {
                nights: formatStakeNights(adjustment.unstakedNights.nights),
              })}
            >
              {formatStayMoney(adjustment.unstakedNights)}
            </Row>
          )}
          {adjustment.host && (
            <Row label={t('stay_create_line_adjustment')}>
              {formatStayMoney(adjustment.host)}
            </Row>
          )}
        </>
      )}
      {(totals.length > 0 || fiat) && (
        <Row
          label={t('stay_create_line_total')}
          className={`font-medium text-gray-900 ${
            lines ? 'border-t border-foreground/10 pt-1.5' : ''
          }`}
        >
          {totals.length
            ? totals.map(formatStayMoney).join(' · ')
            : formatStayMoney(fiat)}
        </Row>
      )}
      {lock && <StayVatSummary priceLock={lock} dense />}
      {hasValue(stay.fiatPaid) && (
        <Row
          label={t('stay_payment_page_breakdown_card_paid')}
          className="text-gray-600"
        >
          −{formatStayMoney(stay.fiatPaid)}
        </Row>
      )}
      {hasValue(stay.tokensStaked) && (
        <Row
          label={t('stay_create_line_tokens_staked')}
          className="text-gray-600"
        >
          {formatStayMoney(stay.tokensStaked)}
        </Row>
      )}
      {hasValue(stay.creditsPaid) && (
        <Row
          label={t('stay_payment_summary_credits_paid')}
          className="text-gray-600"
        >
          {formatStayMoney(stay.creditsPaid)}
        </Row>
      )}
      {hasValue(change) && (
        <Row label={t('stay_payment_summary_change')}>
          {formatStayMoney(change)}
        </Row>
      )}
      <div className="mt-3 flex flex-row items-center justify-between gap-3">
        <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground shrink min-w-0">
          {t('stay_payment_page_amount_title')}
        </p>
        <p
          data-testid="stay-payment-amount-due"
          className="text-xl sm:text-2xl font-semibold text-gray-900 tabular-nums text-right shrink-0"
        >
          {formatStayMoney({ val: fiatOwed, cur: fiatCur })}
        </p>
      </div>
      {hasValue(stay.paymentDelta?.fiat) && (
        <p className="text-xs text-muted-foreground leading-snug">
          {t('stay_payment_page_delta_note')}
        </p>
      )}
    </div>
  );
}
