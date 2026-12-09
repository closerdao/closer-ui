import { useTranslations } from 'next-intl';

import type { PriceLock } from '../types/stay';
import { formatVatRatePercent, hasMultipleVatRates } from '../utils/stayVat';
import { formatStayMoney } from '../utils/stays.api';

/** "Including Tax (VAT)": the price lock's VAT, itemized per line when the lines carry different rates. */
const StayVatSummary = ({
  priceLock,
  dense,
}: {
  priceLock: PriceLock;
  /** Compact styling for the payment-page summary card. */
  dense?: boolean;
}) => {
  const t = useTranslations();
  const rows = priceLock.vatBreakdown ?? [];
  const showBreakdown = hasMultipleVatRates(rows);
  const total = priceLock.vat ?? { val: 0, cur: priceLock.total.cur };

  return (
    <>
      <div
        className={
          dense
            ? 'flex justify-between gap-2 text-gray-600'
            : 'flex justify-between items-baseline'
        }
      >
        <span className={dense ? 'italic' : 'italic text-gray-600'}>
          {t('stay_create_line_tax_included')}
        </span>
        <span className={dense ? 'tabular-nums shrink-0' : 'text-gray-900'}>
          {formatStayMoney(total)}
        </span>
      </div>
      {showBreakdown &&
        rows.map((row, index) => (
          <div
            key={`${row.line}-${row.rate}-${index}`}
            className={`flex justify-between items-baseline gap-2 pl-3 text-gray-500 ${
              dense ? 'text-[11px]' : 'text-xs'
            }`}
          >
            <span>
              {t(`stay_create_line_${row.line}`)} (
              {formatVatRatePercent(row.rate)}%)
            </span>
            <span className="tabular-nums shrink-0">
              {formatStayMoney(row.amount)}
            </span>
          </div>
        ))}
    </>
  );
};

export default StayVatSummary;
