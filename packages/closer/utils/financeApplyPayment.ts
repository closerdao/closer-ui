import { UPLOAD_FILE_PATH } from '../constants';
import { FileUploadResult } from '../types/api';
import { FinanceApplication } from '../types/subscriptions';
import { throwApiError, trpc } from './trpc';
import { uploadForm } from './uploads';

export type FinanceApplyPaymentRequest = Parameters<
  typeof trpc.token.applyFinancePayment.mutate
>[0];

export type FinanceAppliedPlan = Awaited<
  ReturnType<typeof trpc.token.applyFinancePayment.mutate>
>;

// One payment's identity and its uploaded proof, kept until it is recorded.
export type PendingFinancePayment = {
  idempotencyKey: string;
  proofUrl?: string;
};

const pendingStorageKey = (planId: string) => `financePayment:${planId}`;

export const loadPendingFinancePayment = (
  planId: string,
): PendingFinancePayment | null => {
  try {
    const raw = sessionStorage.getItem(pendingStorageKey(planId));
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
};

export const savePendingFinancePayment = (
  planId: string,
  pending: PendingFinancePayment,
) => {
  try {
    sessionStorage.setItem(pendingStorageKey(planId), JSON.stringify(pending));
  } catch {}
};

export const clearPendingFinancePayment = (planId: string) => {
  try {
    sessionStorage.removeItem(pendingStorageKey(planId));
  } catch {}
};

// These CONFLICTs mean the key is spent: reload the plan and start a new payment.
export const isSpentFinancePaymentKey = (message: string) =>
  /now applied|idempotencyKey was already used/.test(message);

export const uploadFinancePaymentProof = async (
  file: File,
): Promise<string> => {
  const formData = new FormData();
  formData.append('file', file);
  const { data } = await uploadForm<{ results: FileUploadResult }>(
    UPLOAD_FILE_PATH,
    formData,
  );
  const url = data?.results?.url;
  if (!url) {
    throw new Error('Upload did not return a file URL');
  }
  return url;
};

export const applyFinancePayment = async (
  body: FinanceApplyPaymentRequest,
): Promise<FinanceAppliedPlan> => {
  return trpc.token.applyFinancePayment.mutate(body).catch(throwApiError);
};

export const isAllowedFinancePaymentProofFile = (file: File): boolean =>
  file.type.startsWith('image/') || file.type === 'application/pdf';

export const getNextFinancePaymentRemainingDue = (
  application: FinanceApplication | null | undefined,
  fallbackMonthlyDue: number,
): number => {
  if (!application) {
    return 0;
  }
  const rows = Object.entries(application.paymentsScheduled || {})
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([, value]) => value);

  for (const row of rows) {
    if (row.status === 'paid') {
      continue;
    }
    const due =
      typeof row.amountDue === 'number' && Number.isFinite(row.amountDue)
        ? row.amountDue
        : fallbackMonthlyDue;
    const paid = Number(row.amountPaid || 0);
    const remaining = Math.round((due - paid + Number.EPSILON) * 100) / 100;
    if (remaining > 0) {
      return remaining;
    }
  }

  return 0;
};
