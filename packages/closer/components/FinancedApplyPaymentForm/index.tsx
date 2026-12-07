import { ChangeEvent, FormEvent, useEffect, useMemo, useState } from 'react';

import { FileText, Upload, X } from 'lucide-react';
import { useTranslations } from 'next-intl';

import { FinanceApplication } from '../../types/subscriptions';
import { parseMessageFromError } from '../../utils/common';
import { getFinancedMonthlyAmountDue } from '../../utils/financeApplicationMonthlyDue';
import {
  FINANCE_PAYMENT_METHODS,
  FinanceAppliedPlan,
  FinancePaymentDraft,
  applyFinancePayment,
  clearFinancePaymentDraft,
  dropFinancePaymentDraftProof,
  getNextFinancePaymentRemainingDue,
  isAllowedFinancePaymentProofFile,
  isSpentFinancePaymentKey,
  loadFinancePaymentDraft,
  saveFinancePaymentDraft,
  uploadFinancePaymentProof,
} from '../../utils/financeApplyPayment';
import { Button, Heading, Input } from '../ui';
import Dropdown from '../ui/Select/Dropdown';

type PaymentMethod = FinancePaymentDraft['method'];
type PendingFinancePayment = Pick<
  FinancePaymentDraft,
  'idempotencyKey' | 'proofUrl'
>;

const newPayment = (): PendingFinancePayment => ({
  idempotencyKey: crypto.randomUUID(),
});

interface FinancedApplyPaymentFormProps {
  applicationId: string;
  application: FinanceApplication;
  onApplied: (updated: FinanceAppliedPlan | null) => Promise<void> | void;
}

const FinancedApplyPaymentForm = ({
  applicationId,
  application,
  onApplied,
}: FinancedApplyPaymentFormProps) => {
  const t = useTranslations();
  const scheduleCount = Object.keys(application.paymentsScheduled || {}).length;
  const fallbackMonthlyDue = getFinancedMonthlyAmountDue(
    application,
    scheduleCount,
  );
  const suggestedAmount = useMemo(
    () => getNextFinancePaymentRemainingDue(application, fallbackMonthlyDue),
    [application, fallbackMonthlyDue],
  );

  const [restored] = useState(() => loadFinancePaymentDraft(applicationId));
  const [amount, setAmount] = useState(
    restored
      ? String(restored.amount)
      : suggestedAmount > 0
        ? String(suggestedAmount)
        : '',
  );
  const [paymentDate, setPaymentDate] = useState(restored?.date ?? '');
  const [method, setMethod] = useState<PaymentMethod>(
    restored?.method ?? 'bank-transfer',
  );
  const [note, setNote] = useState(restored?.note ?? '');
  const [proofFile, setProofFile] = useState<File | null>(null);
  const [proofPreviewUrl, setProofPreviewUrl] = useState<string | null>(null);
  const [pending, setPending] = useState<PendingFinancePayment>(() =>
    restored
      ? { idempotencyKey: restored.idempotencyKey, proofUrl: restored.proofUrl }
      : newPayment(),
  );
  const [isUploading, setIsUploading] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  useEffect(() => {
    // A payment awaiting retry keeps its amount: the API refuses its key with other details.
    if (suggestedAmount > 0 && !loadFinancePaymentDraft(applicationId)) {
      setAmount(String(suggestedAmount));
    }
  }, [suggestedAmount, application._id]);

  useEffect(() => {
    return () => {
      if (proofPreviewUrl) {
        URL.revokeObjectURL(proofPreviewUrl);
      }
    };
  }, [proofPreviewUrl]);

  const clearProof = () => {
    if (proofPreviewUrl) {
      URL.revokeObjectURL(proofPreviewUrl);
    }
    setProofFile(null);
    setProofPreviewUrl(null);
    setPending(({ idempotencyKey }) => ({ idempotencyKey }));
    dropFinancePaymentDraftProof(applicationId);
  };

  const startNewPayment = () => {
    clearFinancePaymentDraft(applicationId);
    clearProof();
    setPending(newPayment());
  };

  const handleProofSelected = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0] || null;
    event.target.value = '';
    setError('');
    setSuccess('');
    if (!file) {
      return;
    }
    if (!isAllowedFinancePaymentProofFile(file)) {
      setError(t('token_sales_dashboard_financed_apply_payment_proof_invalid'));
      return;
    }
    if (proofPreviewUrl) {
      URL.revokeObjectURL(proofPreviewUrl);
    }
    // Same key: if the old proof was recorded, the API refuses this one instead of recording twice.
    setPending(({ idempotencyKey }) => ({ idempotencyKey }));
    dropFinancePaymentDraftProof(applicationId);
    setProofFile(file);
    setProofPreviewUrl(
      file.type.startsWith('image/') ? URL.createObjectURL(file) : null,
    );
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (!(proofFile || pending.proofUrl) || !(Number(amount) > 0)) {
      return;
    }
    setError('');
    setSuccess('');
    setIsSubmitting(true);
    try {
      let { proofUrl } = pending;
      if (!proofUrl) {
        setIsUploading(true);
        proofUrl = await uploadFinancePaymentProof(proofFile as File);
        setIsUploading(false);
      }
      const payment: FinancePaymentDraft = {
        idempotencyKey: pending.idempotencyKey,
        proofUrl,
        amount: Number(amount),
        method,
        date: paymentDate.trim() || undefined,
        note: note.trim() || undefined,
      };
      setPending({ idempotencyKey: payment.idempotencyKey, proofUrl });
      saveFinancePaymentDraft(applicationId, payment);

      const updated = await applyFinancePayment({
        id: applicationId,
        ...payment,
        proofUrl,
      });
      startNewPayment();
      setNote('');
      setPaymentDate('');
      setSuccess(t('token_sales_dashboard_financed_apply_payment_success'));
      await onApplied(updated);
    } catch (err) {
      const message = parseMessageFromError(err);
      setError(message);
      if (isSpentFinancePaymentKey(message)) {
        startNewPayment();
        await onApplied(null);
      }
    } finally {
      setIsUploading(false);
      setIsSubmitting(false);
    }
  };

  const canSubmit =
    !isSubmitting &&
    !isUploading &&
    Number(amount) > 0 &&
    Boolean(proofFile || pending.proofUrl);

  return (
    <div className="flex flex-col gap-3">
      <Heading level={4}>
        {t('token_sales_dashboard_financed_apply_payment_title')}
      </Heading>
      <p className="text-sm text-gray-600">
        {t('token_sales_dashboard_financed_apply_payment_intro')}
      </p>
      <form onSubmit={handleSubmit} className="flex flex-col gap-3">
        <Input
          label={t('token_sales_dashboard_financed_apply_payment_amount')}
          type="number"
          min={0}
          step="0.01"
          value={amount}
          isDisabled={isSubmitting}
          onChange={(event) => setAmount(event.target.value)}
        />
        <Input
          label={t('token_sales_dashboard_financed_apply_payment_date')}
          type="date"
          value={paymentDate}
          isDisabled={isSubmitting}
          onChange={(event) => setPaymentDate(event.target.value)}
        />
        <Dropdown
          label={t('token_sales_dashboard_financed_apply_payment_method')}
          value={method}
          isDisabled={isSubmitting}
          options={FINANCE_PAYMENT_METHODS.map((value) => ({
            value,
            label: t(
              `token_sales_dashboard_financed_apply_payment_method_${value.replace(
                '-',
                '_',
              )}`,
            ),
          }))}
          onChange={(value: string) => setMethod(value as PaymentMethod)}
        />
        <Input
          label={t('token_sales_dashboard_financed_apply_payment_note')}
          type="text"
          value={note}
          isDisabled={isSubmitting}
          onChange={(event) => setNote(event.target.value)}
          placeholder={t(
            'token_sales_dashboard_financed_apply_payment_note_placeholder',
          )}
        />

        <div className="flex flex-col gap-2">
          <p className="text-sm font-medium">
            {t('token_sales_dashboard_financed_apply_payment_proof')}
          </p>
          <label
            htmlFor="finance-payment-proof"
            className={`flex cursor-pointer flex-col items-center justify-center gap-2 rounded-lg border border-dashed p-6 text-center transition-colors ${
              proofFile || pending.proofUrl
                ? 'border-accent bg-accent-light'
                : 'border-gray-300 hover:border-accent'
            }`}
          >
            {proofFile ? (
              <>
                {proofPreviewUrl ? (
                  <img
                    src={proofPreviewUrl}
                    alt={proofFile.name}
                    className="max-h-32 object-contain"
                  />
                ) : (
                  <FileText className="h-10 w-10 text-gray-500" />
                )}
                <span className="text-sm text-gray-700 break-all">
                  {proofFile.name}
                </span>
              </>
            ) : pending.proofUrl ? (
              <>
                <FileText className="h-10 w-10 text-gray-500" />
                <span className="text-sm text-gray-700 break-all">
                  {pending.proofUrl.split('/').pop()}
                </span>
              </>
            ) : (
              <>
                <Upload className="h-10 w-10 text-gray-400" />
                <span className="text-sm text-gray-600">
                  {t('token_sales_dashboard_financed_apply_payment_proof_hint')}
                </span>
              </>
            )}
            <input
              id="finance-payment-proof"
              type="file"
              accept="image/*,.pdf,application/pdf"
              className="hidden"
              disabled={isSubmitting}
              onChange={handleProofSelected}
            />
          </label>
          {(proofFile || pending.proofUrl) && (
            <Button
              type="button"
              variant="secondary"
              isFullWidth={false}
              isEnabled={!isSubmitting}
              onClick={clearProof}
              className="self-start"
            >
              <span className="inline-flex items-center gap-1">
                <X className="h-3.5 w-3.5" />
                {t('token_sales_dashboard_financed_apply_payment_proof_clear')}
              </span>
            </Button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <Button
            type="submit"
            isLoading={isSubmitting || isUploading}
            isEnabled={canSubmit}
          >
            {isUploading
              ? t('token_sales_dashboard_financed_apply_payment_uploading')
              : t('token_sales_dashboard_financed_apply_payment_submit')}
          </Button>
          {error && (
            <div className="flex flex-col gap-1">
              <p className="text-sm text-red-500">{error}</p>
              {isSpentFinancePaymentKey(error) && (
                <p className="text-sm text-gray-600">
                  {t('token_sales_dashboard_financed_apply_payment_check_plan')}
                </p>
              )}
            </div>
          )}
          {success && <p className="text-sm text-green-600">{success}</p>}
        </div>
      </form>
    </div>
  );
};

export default FinancedApplyPaymentForm;
