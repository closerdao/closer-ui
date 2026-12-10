import Head from 'next/head';
import { useRouter } from 'next/router';

import { useEffect, useMemo, useRef, useState } from 'react';

import Wallet from '../../../components/Wallet';
import {
  Button,
  Card,
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  ErrorMessage,
  Heading,
  Spinner,
  Textarea,
} from '../../../components/ui';
import { Badge } from '../../../components/ui/badge';

import { ChevronDown, ChevronUp, Info } from 'lucide-react';
import { useTranslations } from 'next-intl';

import { TOKEN_PURCHASE_TERMS_DOC_URL } from '../../../constants';
import { useAuth } from '../../../contexts/auth';
import { usePlatform } from '../../../contexts/platform';
import { useConfig } from '../../../hooks/useConfig';
import { GeneralConfig } from '../../../types';
import { AccountingEntitiesConfig, TokenSale } from '../../../types/api';
import { Charge } from '../../../types/booking';
import { FinanceApplication } from '../../../types/subscriptions';
import {
  resolveAccountingEntityForProduct,
  resolveAccountingEntityFromSale,
} from '../../../utils/accountingEntityResolve';
import { getCachedConfig } from '../../../utils/cachedConfig.helpers';
import { listCharges } from '../../../utils/charges';
import { parseMessageFromError } from '../../../utils/common';
import {
  formatIsoFiatAmount,
  isIso4217Currency,
} from '../../../utils/currencyFormat';
import { isFeatureEnabled } from '../../../utils/featureRegistry';
import {
  getFinancedMonthlyAmountDue,
  getScheduleMonthAmountDue,
} from '../../../utils/financeApplicationMonthlyDue';
import {
  getFinanceOverdueSince,
  getFinanceScheduleRowStatus,
  getFinanceScheduleRows,
  getNextPaymentAmountForFinance,
  getNextPaymentDueDateForFinance,
  isFinanceDepositDue,
} from '../../../utils/financeApplicationScheduleHelpers';
import {
  getFinanceRepaymentProgress,
  getFinanceTotalRepayable,
} from '../../../utils/financeApplicationTotals';
import { loadFinanceApplication } from '../../../utils/financeApplications';
import { financeChargeMethodLabelKey } from '../../../utils/financeApplyPayment';
import {
  canCancelFinanceApplication,
  getFinanceCancellationSummary,
  isFinanceApplicationCancelled,
} from '../../../utils/financeCancellation';
import { resolveDepositTokenSaleForFinanceApplication } from '../../../utils/financeDepositSaleResolve';
import {
  financeApplicationStatusBadgeVariant,
  financeApplicationStatusLabelKey,
  paymentScheduleRowBadgeVariant,
  paymentScheduleRowStatusLabelKey,
} from '../../../utils/orderStatusBadge';
import {
  formatPageTitle,
  resolvePlatformName,
} from '../../../utils/platformName';
import { fetchSales } from '../../../utils/sales';
import { cancelFinance } from '../../../utils/token.api';
import PageNotFound from '../../not-found';

const COLLAPSED_ITEMS_LIMIT = 3;

const financedExpandToggleClassName =
  'inline-flex items-center gap-1 self-start rounded border border-gray-900 px-2 py-1 text-xs text-gray-900 hover:bg-black/[0.04]';

const chargeSortEpoch = (charge: Charge) => {
  const raw = charge.date as unknown as string | Date | undefined;
  if (!raw) return 0;
  const ms = new Date(raw).getTime();
  return Number.isNaN(ms) ? 0 : ms;
};

const formatDate = (date: Date | string | null | undefined) => {
  if (!date) return '-';
  const d = new Date(date);
  if (Number.isNaN(d.getTime())) return '-';
  return d.toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
};

const FinancedTokenApplicationPage = () => {
  const generalConfig = getCachedConfig('general') as GeneralConfig | null;
  const accountingEntitiesConfig = getCachedConfig(
    'accounting-entities',
  ) as AccountingEntitiesConfig | null;
  const t = useTranslations();
  const defaultConfig = useConfig();
  const platformName = resolvePlatformName(generalConfig, defaultConfig);
  const { user, isLoading: isAuthLoading } = useAuth();
  const { platform } = usePlatform();
  const router = useRouter();
  const platformRef = useRef(platform);
  platformRef.current = platform;
  const detailFetchSeq = useRef(0);
  const { applicationId } = router.query;
  const id = typeof applicationId === 'string' ? applicationId : '';

  const [isLoadingApplication, setIsLoadingApplication] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [application, setApplication] = useState<FinanceApplication | null>(
    null,
  );
  const [depositSale, setDepositSale] = useState<TokenSale | null>(null);
  const [linkedCharges, setLinkedCharges] = useState<Charge[]>([]);
  const [linkedChargesLoading, setLinkedChargesLoading] = useState(false);
  const [chargesExpanded, setChargesExpanded] = useState(false);
  const [scheduleExpanded, setScheduleExpanded] = useState(false);
  const [contractDetailsExpanded, setContractDetailsExpanded] = useState(false);
  const [reloadToken, setReloadToken] = useState(0);
  const [isCancelDialogOpen, setIsCancelDialogOpen] = useState(false);
  const [cancelReason, setCancelReason] = useState('');
  const [isCancelling, setIsCancelling] = useState(false);
  const [cancelError, setCancelError] = useState<string | null>(null);

  useEffect(() => {
    if (isAuthLoading || !router.isReady) return;
    if (!user) {
      router.push(`/signup?back=${encodeURIComponent(router.asPath)}`);
      return;
    }
    if (!id) {
      setError(t('token_financed_not_found'));
      setIsLoadingApplication(false);
      return;
    }
    const seq = ++detailFetchSeq.current;
    let cancelled = false;

    const load = async () => {
      const finance = platformRef.current?.financeapplication;
      if (!finance) {
        if (!cancelled && seq === detailFetchSeq.current) {
          setIsLoadingApplication(false);
        }
        return;
      }
      setError(null);
      setIsLoadingApplication(true);
      try {
        // `get` sends the plan's charges and paid totals; `list` sends charge ids only.
        const action = await loadFinanceApplication(platformRef.current, id, {
          force: true,
        });
        const first = (action?.results?.toJS?.() ??
          null) as FinanceApplication | null;
        if (!cancelled && seq === detailFetchSeq.current) {
          if (!first) {
            setError(t('token_financed_not_found'));
            setApplication(null);
          } else {
            setApplication(first);
          }
        }
      } catch (err: unknown) {
        if (!cancelled && seq === detailFetchSeq.current) {
          setError(parseMessageFromError(err));
        }
      } finally {
        if (!cancelled && seq === detailFetchSeq.current) {
          setIsLoadingApplication(false);
        }
      }
    };

    void load();
    return () => {
      cancelled = true;
    };
  }, [
    isAuthLoading,
    router.isReady,
    user?._id,
    id,
    router.asPath,
    t,
    reloadToken,
  ]);

  useEffect(() => {
    if (
      !application ||
      application.status !== 'pending-payment' ||
      !user?._id
    ) {
      setDepositSale(null);
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const results = await fetchSales({
          where: {
            createdBy: user._id,
            product_type: 'token',
            status: 'pending-payment',
          },
          sort: '-created',
          limit: 40,
        });
        const rows = Array.isArray(results) ? results : [];
        const resolved = resolveDepositTokenSaleForFinanceApplication(
          application,
          rows as TokenSale[],
        );
        if (!cancelled) {
          setDepositSale(resolved);
        }
      } catch {
        if (!cancelled) {
          setDepositSale(null);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [application, user?._id]);

  useEffect(() => {
    if (!application?._id || !user?._id) {
      setLinkedCharges([]);
      return;
    }
    let cancelled = false;
    (async () => {
      setLinkedChargesLoading(true);
      try {
        const res = await listCharges(
          {
            linkedObjectType: 'FinanceApplication',
            linkedObjectId: application._id,
          },
          { limit: 100 },
        );
        const rows = Array.isArray(res?.data?.results) ? res.data.results : [];
        const normalized = [...(rows as Charge[])].sort(
          (a, b) => chargeSortEpoch(b) - chargeSortEpoch(a),
        );
        if (!cancelled) {
          setLinkedCharges(normalized);
        }
      } catch {
        if (!cancelled) {
          setLinkedCharges([]);
        }
      } finally {
        if (!cancelled) {
          setLinkedChargesLoading(false);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [application?._id, user?._id]);

  useEffect(() => {
    setChargesExpanded(false);
    setScheduleExpanded(false);
  }, [application?._id]);

  const scheduleRows = useMemo(
    () => getFinanceScheduleRows(application?.paymentsScheduled),
    [application?.paymentsScheduled],
  );
  const monthlyInstallmentDue = useMemo(
    () => getFinancedMonthlyAmountDue(application, scheduleRows.length),
    [application, scheduleRows.length],
  );
  const paidMonths = scheduleRows.filter((row) => row.status === 'paid').length;
  const pendingMonths = scheduleRows.length - paidMonths;
  const nextPaymentDate = application
    ? getNextPaymentDueDateForFinance(application)
    : null;
  const nextPaymentAmount = application
    ? getNextPaymentAmountForFinance(application)
    : 0;
  const isDepositDue = application ? isFinanceDepositDue(application) : false;
  const overdueSince = application ? getFinanceOverdueSince(application) : null;
  const totalRepayable = useMemo(
    () => getFinanceTotalRepayable(application),
    [application],
  );
  const cancellationSummary = useMemo(
    () => getFinanceCancellationSummary(application),
    [application],
  );
  const {
    totalPaid: paidChargesTotal,
    depositAmount,
    isDepositPaid,
  } = cancellationSummary;
  const repaymentProgress =
    paidChargesTotal === null
      ? null
      : getFinanceRepaymentProgress(paidChargesTotal, totalRepayable);
  const canCancel = canCancelFinanceApplication(application);
  const isCancelled = isFinanceApplicationCancelled(application);
  const visibleScheduleRows = useMemo(() => {
    if (scheduleExpanded || scheduleRows.length <= COLLAPSED_ITEMS_LIMIT) {
      return scheduleRows;
    }
    return scheduleRows.slice(0, COLLAPSED_ITEMS_LIMIT);
  }, [scheduleRows, scheduleExpanded]);
  const visibleLinkedCharges = useMemo(() => {
    if (chargesExpanded || linkedCharges.length <= COLLAPSED_ITEMS_LIMIT) {
      return linkedCharges;
    }
    return linkedCharges.slice(0, COLLAPSED_ITEMS_LIMIT);
  }, [linkedCharges, chargesExpanded]);

  const chargeStatusLabel = (status: string | undefined) => {
    switch (status) {
      case 'paid':
        return t('order_status_paid');
      case 'pending-payment':
        return t('order_status_pending_payment');
      case 'canceled':
      case 'cancelled':
        return t('order_status_cancelled');
      case 'completed':
        return t('order_status_completed');
      default:
        return status || '-';
    }
  };
  const chargeMethodLabel = (
    charge: Parameters<typeof financeChargeMethodLabelKey>[0],
  ) => {
    const key = financeChargeMethodLabelKey(charge);
    return key ? t(key) : charge.method || '-';
  };
  const tokensAccrued = application?.tokensAccrued || 0;
  const tokensDistributed = application?.tokensDistributed || 0;
  const tokensAvailable = Math.max(tokensAccrued - tokensDistributed, 0);

  const issuerEntity = useMemo(
    () =>
      resolveAccountingEntityFromSale(
        depositSale?.entity,
        accountingEntitiesConfig?.elements,
      ) ??
      resolveAccountingEntityForProduct(
        'financed-tokens',
        accountingEntitiesConfig?.elements,
      ),
    [depositSale?.entity, accountingEntitiesConfig?.elements],
  );

  const invoiceCurrency = useMemo(() => {
    const raw = depositSale?.currency?.trim();
    if (!raw) return 'EUR';
    const upper = raw.toUpperCase();
    return isIso4217Currency(upper) ? upper : 'EUR';
  }, [depositSale?.currency]);

  const depositReminderMemo = useMemo(() => {
    const fromSale = depositSale?.memoCode?.trim() ?? '';
    const fromApp = application?.memoCode?.trim() ?? '';
    return fromSale || fromApp;
  }, [depositSale?.memoCode, application?.memoCode]);

  const bankInstructionsFormattedAmount = useMemo(() => {
    if (!application || application.status !== 'pending-payment') {
      return '';
    }
    if (depositSale) {
      return formatIsoFiatAmount(
        Number(depositSale.total_price),
        invoiceCurrency,
        router.locale || undefined,
        { min: 2, max: 2 },
      );
    }
    const down = Number(application.downPaymentAmount || 0);
    return formatIsoFiatAmount(down, 'EUR', router.locale || undefined, {
      min: 2,
      max: 2,
    });
  }, [application, depositSale, invoiceCurrency, router.locale]);

  const payerIbanLastFour = useMemo(() => {
    const iban = application?.iban?.replace(/\s/g, '') ?? '';
    return iban.length >= 4 ? iban.slice(-4) : '';
  }, [application?.iban]);

  const bankBeneficiaryDisplay =
    issuerEntity?.legalName?.trim() || t('oasa_beneficiary_name');
  const bankIbanDisplay = issuerEntity?.iban?.trim() || t('oasa_iban_value');
  const bankBicDisplay = issuerEntity?.bic?.trim() || t('oasa_bic_value');
  const bankAddressDisplay =
    issuerEntity?.address?.trim() || t('oasa_address_value');

  const showDepositBankReminder = application?.status === 'pending-payment';

  const financedMemoReferenceBlock = depositReminderMemo ? (
    <div className="flex flex-col gap-2">
      <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3">
        <p className="text-xs font-semibold uppercase tracking-wide text-amber-950">
          {t('sale_summary_bank_transfer_reference_label')}
        </p>
        <p className="text-xl font-mono font-semibold text-gray-900 mt-1 tracking-wide">
          {depositReminderMemo}
        </p>
      </div>
      <p className="text-xs text-gray-600 italic leading-relaxed">
        {t('token_financed_memo_code_payment_note')}
      </p>
    </div>
  ) : null;

  const handleCancelDialogOpenChange = (open: boolean) => {
    if (open) {
      setCancelReason('');
      setCancelError(null);
    }
    setIsCancelDialogOpen(open);
  };

  const handleConfirmCancellation = async () => {
    const reason = cancelReason.trim();
    if (!application?._id || !reason) {
      return;
    }
    setIsCancelling(true);
    setCancelError(null);
    try {
      await cancelFinance(application._id, reason);
      setIsCancelDialogOpen(false);
      setCancelReason('');
      setReloadToken((value) => value + 1);
    } catch (err: unknown) {
      setCancelError(parseMessageFromError(err));
    } finally {
      setIsCancelling(false);
    }
  };

  if (!isFeatureEnabled('citizenship', defaultConfig)) {
    return <PageNotFound error="" />;
  }

  if (isAuthLoading || isLoadingApplication) {
    return (
      <div className="w-full max-w-screen-sm mx-auto p-8 flex justify-center">
        <Spinner />
      </div>
    );
  }

  if (!user) return null;

  return (
    <>
      <Head>
        <title>
          {formatPageTitle(t('token_financed_contract_title'), platformName)}
        </title>
      </Head>
      <div className="w-full max-w-screen-sm mx-auto py-8 px-4 flex flex-col gap-6">
        <Heading level={1}>{t('token_financed_contract_title')}</Heading>
        {error && <ErrorMessage error={error} />}
        {application && (
          <>
            {showDepositBankReminder ? (
              <Card className="p-4 flex flex-col gap-5">
                <p className="text-sm text-gray-700 leading-relaxed">
                  {t('token_financed_deposit_reminder_intro')}
                </p>
                {financedMemoReferenceBlock}
                <div className="flex items-center justify-between gap-4 border-b border-gray-100 pb-3">
                  <span className="card-feature">
                    {t('sale_summary_total')}
                  </span>
                  <span className="text-lg font-semibold tabular-nums">
                    {bankInstructionsFormattedAmount}
                  </span>
                </div>
                <div className="flex flex-col gap-3">
                  <div className="flex flex-col gap-0.5">
                    <span className="card-feature">
                      {t('oasa_beneficiary')}
                    </span>
                    <span className="text-sm text-gray-900">
                      {bankBeneficiaryDisplay}
                    </span>
                  </div>
                  <div className="flex flex-col gap-0.5">
                    <span className="card-feature">{t('oasa_iban')}</span>
                    <span className="text-sm font-mono text-gray-900 break-all">
                      {bankIbanDisplay}
                    </span>
                  </div>
                  <div className="flex flex-col gap-0.5">
                    <span className="card-feature">{t('oasa_bic')}</span>
                    <span className="text-sm text-gray-900">
                      {bankBicDisplay}
                    </span>
                  </div>
                  <div className="flex flex-col gap-0.5">
                    <span className="card-feature">{t('oasa_address')}</span>
                    <span className="text-sm text-gray-900 whitespace-pre-line">
                      {bankAddressDisplay}
                    </span>
                  </div>
                </div>
                {payerIbanLastFour ? (
                  <p className="text-xs text-gray-600">
                    {t('sale_summary_bank_transfer_from_account', {
                      lastFour: payerIbanLastFour,
                    })}
                  </p>
                ) : null}
                <p className="text-sm text-gray-700 leading-relaxed">
                  {t.rich('token_financed_bank_transfer_footer', {
                    termsLink: (chunks) => (
                      <a
                        href={TOKEN_PURCHASE_TERMS_DOC_URL}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-accent underline"
                      >
                        {chunks}
                      </a>
                    ),
                  })}
                </p>
                {!user?.walletAddress ? (
                  <div className="flex gap-4 bg-neutral p-6 pb-8 rounded-lg border-t border-gray-100 pt-5">
                    <Info className="flex-shrink-0 w-8 h-8 text-gray-400" />
                    <div className="flex flex-col gap-4 pt-0.5">
                      <p>{t('token_sale_bank_transfer_no_wallet_intro')}</p>
                      <p>
                        {t.rich('token_sale_bank_transfer_no_wallet_step_1', {
                          link: (chunks) => (
                            <a
                              href="https://www.youtube.com/watch?v=f3vwOxSLBUc"
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-accent underline"
                            >
                              {chunks}
                            </a>
                          ),
                        })}
                      </p>
                      <p>{t('token_sale_bank_transfer_no_wallet_step_2')}</p>
                      <Wallet />
                    </div>
                  </div>
                ) : null}
              </Card>
            ) : null}

            <Card className="p-4 flex flex-col gap-4">
              {nextPaymentDate || isDepositDue ? (
                <div className="flex flex-col gap-1 border-b pb-4">
                  <p className="card-feature">
                    {t(
                      isDepositDue
                        ? 'token_financed_down_payment_due'
                        : 'token_financed_next_payment_due',
                    )}
                  </p>
                  <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                    <p className="text-2xl font-bold">
                      {formatIsoFiatAmount(nextPaymentAmount, 'EUR')}
                    </p>
                    {isDepositDue ? null : (
                      <div className="flex items-center gap-2">
                        <p className="text-base">
                          {formatDate(nextPaymentDate)}
                        </p>
                        {overdueSince ? (
                          <Badge variant="destructive">
                            {t('payment_schedule_row_overdue')}
                          </Badge>
                        ) : null}
                      </div>
                    )}
                  </div>
                </div>
              ) : null}

              <div className="flex flex-col gap-2">
                <div className="flex flex-wrap items-baseline justify-between gap-x-4">
                  <p className="card-feature">
                    {t('token_financed_repaid_label')}
                  </p>
                  <p className="text-sm">
                    <span className="font-bold">
                      {paidChargesTotal === null
                        ? '-'
                        : formatIsoFiatAmount(paidChargesTotal, 'EUR')}
                    </span>
                    {' / '}
                    {formatIsoFiatAmount(totalRepayable, 'EUR')}
                  </p>
                </div>
                {repaymentProgress !== null && (
                  <div
                    className="h-2 w-full overflow-hidden rounded-full bg-neutral"
                    role="progressbar"
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={Math.round(repaymentProgress * 100)}
                    aria-label={t('token_financed_repaid_label')}
                  >
                    <div
                      className="h-full bg-accent"
                      style={{ width: `${repaymentProgress * 100}%` }}
                    />
                  </div>
                )}
              </div>

              <div className="flex items-center justify-between gap-3">
                <p className="card-feature">
                  {t('token_sales_dashboard_status')}
                </p>
                <Badge
                  variant={financeApplicationStatusBadgeVariant(
                    application.status,
                  )}
                >
                  {t(financeApplicationStatusLabelKey(application.status))}
                </Badge>
              </div>
              {isDepositPaid ? (
                <div className="flex items-center justify-between gap-3">
                  <p className="card-feature">
                    {t('token_financed_deposit_paid_label')}
                  </p>
                  <p className="text-sm font-semibold">
                    {formatIsoFiatAmount(depositAmount, 'EUR')}
                  </p>
                </div>
              ) : null}
              {!showDepositBankReminder ? financedMemoReferenceBlock : null}

              <button
                type="button"
                className={financedExpandToggleClassName}
                aria-expanded={contractDetailsExpanded}
                onClick={() =>
                  setContractDetailsExpanded(!contractDetailsExpanded)
                }
              >
                {t('token_financed_contract_details')}
                {contractDetailsExpanded ? (
                  <ChevronUp className="w-3 h-3" />
                ) : (
                  <ChevronDown className="w-3 h-3" />
                )}
              </button>

              {contractDetailsExpanded ? (
                <div className="flex flex-col gap-3 border-t pt-3">
                  <div className="flex items-center justify-between gap-3">
                    <p className="card-feature">
                      {t('token_sales_dashboard_financed_application_id')}
                    </p>
                    <p className="text-xs font-mono">{application._id}</p>
                  </div>
                  <div className="flex items-center justify-between gap-3">
                    <p className="card-feature">
                      {t('token_sales_dashboard_financed_pending_months')}
                    </p>
                    <p className="text-sm">{pendingMonths}</p>
                  </div>
                  <div className="flex items-center justify-between gap-3">
                    <p className="card-feature">
                      {t('token_sales_dashboard_financed_paid_months')}
                    </p>
                    <p className="text-sm">{paidMonths}</p>
                  </div>
                  <div className="flex items-center justify-between gap-3">
                    <p className="card-feature">
                      {t(
                        'token_sales_dashboard_financed_total_contract_tokens',
                      )}
                    </p>
                    <p className="text-sm font-semibold">
                      {application.tokensToFinance || 0}
                    </p>
                  </div>
                  <div className="flex items-center justify-between gap-3">
                    <p className="card-feature">
                      {t('token_sales_dashboard_financed_tokens_accrued')}
                    </p>
                    <p className="text-sm">{tokensAccrued}</p>
                  </div>
                  {tokensAccrued === 0 && !isCancelled ? (
                    <p className="text-xs text-gray-600">
                      {t('token_sales_dashboard_financed_tokens_accrued_hint')}
                    </p>
                  ) : null}
                  <div className="flex items-center justify-between gap-3">
                    <p className="card-feature">
                      {t('token_sales_dashboard_financed_tokens_distributed')}
                    </p>
                    <p className="text-sm">{tokensDistributed}</p>
                  </div>
                  <div className="flex items-center justify-between gap-3">
                    <p className="card-feature">
                      {t(
                        'token_sales_dashboard_financed_tokens_available_to_distribute',
                      )}
                    </p>
                    <p className="text-sm">{tokensAvailable}</p>
                  </div>
                  <div className="flex items-center justify-between gap-3">
                    <p className="card-feature">
                      {t('token_sales_dashboard_financed_total_contract_eur')}
                    </p>
                    <p className="text-sm font-semibold">
                      {formatIsoFiatAmount(
                        application.totalToPayInFiat || 0,
                        'EUR',
                      )}
                    </p>
                  </div>
                </div>
              ) : null}
            </Card>

            <Card className="p-4 flex flex-col gap-3">
              <Heading level={3} className="mb-0">
                {t('token_sales_dashboard_financed_charge_history')}
              </Heading>
              {linkedChargesLoading ? (
                <div className="flex justify-center py-6">
                  <Spinner />
                </div>
              ) : linkedCharges.length === 0 ? (
                <p className="text-sm text-gray-600">-</p>
              ) : (
                <>
                  <div className="flex flex-col gap-2">
                    {visibleLinkedCharges.map((charge) => (
                      <div
                        key={charge._id || charge.id}
                        className="border border-gray-100 rounded-lg p-3"
                      >
                        <div className="flex items-center justify-between gap-3">
                          <p className="text-xs text-gray-500">
                            {t('token_sales_dashboard_financed_charge_date')}
                          </p>
                          <p className="text-sm">{formatDate(charge.date)}</p>
                        </div>
                        <div className="flex items-center justify-between gap-3 mt-1">
                          <p className="text-xs text-gray-500">
                            {t('token_sales_dashboard_financed_charge_method')}
                          </p>
                          <p className="text-sm">{chargeMethodLabel(charge)}</p>
                        </div>
                        <div className="flex items-center justify-between gap-3 mt-1">
                          <p className="text-xs text-gray-500">
                            {t('token_sales_dashboard_status')}
                          </p>
                          <Badge
                            variant={
                              charge.status === 'paid' ? 'default' : 'secondary'
                            }
                          >
                            {chargeStatusLabel(charge.status)}
                          </Badge>
                        </div>
                        <div className="flex items-center justify-between gap-3 mt-1">
                          <p className="text-xs text-gray-500">
                            {t('token_sales_dashboard_financed_charge_amount')}
                          </p>
                          <p className="text-sm font-medium tabular-nums">
                            {formatIsoFiatAmount(
                              charge?.amount?.total?.val || 0,
                              'EUR',
                            )}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                  {linkedCharges.length > COLLAPSED_ITEMS_LIMIT ? (
                    <button
                      type="button"
                      className={financedExpandToggleClassName}
                      onClick={() => setChargesExpanded((v) => !v)}
                      aria-expanded={chargesExpanded}
                    >
                      {chargesExpanded ? (
                        <>
                          <ChevronUp
                            className="w-3.5 h-3.5 shrink-0"
                            strokeWidth={2}
                            aria-hidden
                          />
                          <span>{t('token_financed_show_less')}</span>
                        </>
                      ) : (
                        <>
                          <ChevronDown
                            className="w-3.5 h-3.5 shrink-0"
                            strokeWidth={2}
                            aria-hidden
                          />
                          <span>
                            {t('token_financed_show_all_charges', {
                              count: linkedCharges.length,
                            })}
                          </span>
                        </>
                      )}
                    </button>
                  ) : null}
                </>
              )}
            </Card>

            {scheduleRows.length > 0 && !isCancelled && (
              <Card className="p-4 flex flex-col gap-3">
                <Heading level={3} className="mb-0">
                  {t('token_sales_dashboard_financed_payment_schedule')}
                </Heading>
                <div className="flex flex-col gap-2">
                  {visibleScheduleRows.map((row) => {
                    const rowStatus = getFinanceScheduleRowStatus(
                      application,
                      row,
                    );
                    return (
                      <div
                        key={row.month}
                        className="border border-gray-100 rounded-lg p-3"
                      >
                        <div className="flex items-center justify-between gap-3">
                          <p className="text-sm font-medium">{row.month}</p>
                          <Badge
                            variant={paymentScheduleRowBadgeVariant(rowStatus)}
                          >
                            {t(paymentScheduleRowStatusLabelKey(rowStatus))}
                          </Badge>
                        </div>
                        <div className="flex items-center justify-between gap-3 mt-1">
                          <p className="text-xs text-gray-500">
                            {t(
                              'token_sales_dashboard_financed_schedule_payment_date',
                            )}
                          </p>
                          <p className="text-xs">
                            {formatDate(row.paymentDate)}
                          </p>
                        </div>
                        <div className="flex items-center justify-between gap-3 mt-1">
                          <p className="text-xs text-gray-500">
                            {t(
                              'token_sales_dashboard_financed_schedule_amount_due',
                            )}
                          </p>
                          <p className="text-xs">
                            {formatIsoFiatAmount(
                              getScheduleMonthAmountDue(
                                row,
                                monthlyInstallmentDue,
                              ),
                              'EUR',
                            )}
                          </p>
                        </div>
                        <div className="flex items-center justify-between gap-3 mt-1">
                          <p className="text-xs text-gray-500">
                            {t(
                              'token_sales_dashboard_financed_schedule_amount_paid',
                            )}
                          </p>
                          <p className="text-xs">
                            {formatIsoFiatAmount(
                              Number(row.amountPaid || 0),
                              'EUR',
                            )}
                          </p>
                        </div>
                      </div>
                    );
                  })}
                </div>
                {scheduleRows.length > COLLAPSED_ITEMS_LIMIT ? (
                  <button
                    type="button"
                    className={financedExpandToggleClassName}
                    onClick={() => setScheduleExpanded((v) => !v)}
                    aria-expanded={scheduleExpanded}
                  >
                    {scheduleExpanded ? (
                      <>
                        <ChevronUp
                          className="w-3.5 h-3.5 shrink-0"
                          strokeWidth={2}
                          aria-hidden
                        />
                        <span>{t('token_financed_show_less')}</span>
                      </>
                    ) : (
                      <>
                        <ChevronDown
                          className="w-3.5 h-3.5 shrink-0"
                          strokeWidth={2}
                          aria-hidden
                        />
                        <span>
                          {t('token_financed_show_all_payments', {
                            count: scheduleRows.length,
                          })}
                        </span>
                      </>
                    )}
                  </button>
                ) : null}
              </Card>
            )}
            {canCancel ? (
              <Card className="p-4 flex flex-col gap-3">
                <Heading level={3} className="mb-0">
                  {t('token_financed_cancel_section_title')}
                </Heading>
                <p className="text-sm text-gray-700 leading-relaxed">
                  {t('token_financed_cancel_section_intro')}
                </p>
                <Button
                  variant="secondary"
                  onClick={() => handleCancelDialogOpenChange(true)}
                >
                  {t('token_financed_cancel_contract')}
                </Button>
              </Card>
            ) : null}
          </>
        )}
        <Button
          variant="secondary"
          onClick={() => router.push('/token/financed')}
        >
          {t('token_financed_back_to_list')}
        </Button>

        <Dialog
          open={isCancelDialogOpen}
          onOpenChange={handleCancelDialogOpenChange}
        >
          <DialogContent className="max-h-[90vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle>
                {t('token_financed_cancel_dialog_title')}
              </DialogTitle>
            </DialogHeader>
            <div className="flex flex-col gap-4">
              <p className="text-sm text-gray-700 leading-relaxed">
                {t('token_financed_cancel_dialog_intro')}
              </p>

              <div className="rounded-xl border border-gray-200 bg-gray-50 px-4 py-3 flex flex-col gap-2">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-sm text-gray-600">
                    {t('token_financed_cancel_total_paid')}
                  </span>
                  <span className="text-sm font-semibold tabular-nums">
                    {cancellationSummary.totalPaid === null
                      ? '-'
                      : formatIsoFiatAmount(
                          cancellationSummary.totalPaid,
                          'EUR',
                        )}
                  </span>
                </div>
                {cancellationSummary.isDepositPaid ? (
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-sm text-gray-600">
                      {t('token_financed_cancel_deposit_forfeited')}
                    </span>
                    <span className="text-sm font-semibold tabular-nums">
                      -
                      {formatIsoFiatAmount(
                        cancellationSummary.depositAmount,
                        'EUR',
                      )}
                    </span>
                  </div>
                ) : null}
                <div className="flex items-center justify-between gap-3 border-t border-gray-200 pt-2">
                  <span className="text-sm text-gray-900">
                    {t('token_financed_cancel_amount_to_convert')}
                  </span>
                  <span className="text-sm font-semibold tabular-nums">
                    {cancellationSummary.amountToConvert === null
                      ? '-'
                      : formatIsoFiatAmount(
                          cancellationSummary.amountToConvert,
                          'EUR',
                        )}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <span className="text-sm text-gray-600">
                    {t('token_financed_cancel_estimated_tokens')}
                  </span>
                  <span className="text-sm font-semibold tabular-nums">
                    {cancellationSummary.estimatedTokens ?? '-'}
                  </span>
                </div>
                <p className="text-xs text-gray-500 leading-relaxed">
                  {t('token_financed_cancel_estimate_note')}
                </p>
              </div>

              {cancellationSummary.isDepositPaid ? (
                <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3">
                  <p className="text-sm text-amber-950 leading-relaxed">
                    {t('token_financed_cancel_deposit_warning', {
                      deposit: formatIsoFiatAmount(
                        cancellationSummary.depositAmount,
                        'EUR',
                      ),
                    })}
                  </p>
                </div>
              ) : null}

              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="finance-cancel-reason"
                  className="text-sm font-medium text-gray-900"
                >
                  {t('token_financed_cancel_reason_label')}
                </label>
                <Textarea
                  id="finance-cancel-reason"
                  value={cancelReason}
                  onChange={(event) => setCancelReason(event.target.value)}
                  placeholder={t('token_financed_cancel_reason_placeholder')}
                  disabled={isCancelling}
                />
              </div>

              {cancelError ? <ErrorMessage error={cancelError} /> : null}

              <div className="flex flex-col gap-2">
                <Button
                  onClick={handleConfirmCancellation}
                  isEnabled={!isCancelling && cancelReason.trim().length > 0}
                  isLoading={isCancelling}
                >
                  {t('token_financed_cancel_confirm')}
                </Button>
                <Button
                  variant="secondary"
                  isEnabled={!isCancelling}
                  onClick={() => handleCancelDialogOpenChange(false)}
                >
                  {t('token_financed_cancel_keep_contract')}
                </Button>
              </div>
            </div>
          </DialogContent>
        </Dialog>
      </div>
    </>
  );
};

export default FinancedTokenApplicationPage;
