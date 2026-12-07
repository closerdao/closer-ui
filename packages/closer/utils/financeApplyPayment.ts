import { z } from 'zod';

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

export const FINANCE_PAYMENT_METHODS = [
  'cash',
  'crypto',
  'bank-transfer',
  'other',
] as const;

// `/upload/file` answers a URL on the files CDN, the origin NEXT_PUBLIC_CDN_URL points into.
const isUploadedProofUrl = (url: string) => {
  const cdn = process.env.NEXT_PUBLIC_CDN_URL;
  return Boolean(cdn) && url.startsWith(`${new URL(cdn as string).origin}/`);
};

const financePaymentDraft = z.object({
  idempotencyKey: z.uuid(),
  proofUrl: z.string().refine(isUploadedProofUrl).optional(),
  amount: z.number(),
  method: z.enum(FINANCE_PAYMENT_METHODS),
  date: z.string().optional(),
  note: z.string().optional(),
});

// A payment as last sent, kept until it is recorded so a retry sends the same details.
export type FinancePaymentDraft = z.infer<typeof financePaymentDraft>;

const draftStorageKey = (planId: string) => `financePayment:${planId}`;

export const clearFinancePaymentDraft = (planId: string) => {
  try {
    sessionStorage.removeItem(draftStorageKey(planId));
  } catch {}
};

export const loadFinancePaymentDraft = (
  planId: string,
): FinancePaymentDraft | null => {
  try {
    const raw = sessionStorage.getItem(draftStorageKey(planId));
    if (!raw) return null;
    const draft = financePaymentDraft.safeParse(JSON.parse(raw));
    if (draft.success) return draft.data;
  } catch {}
  clearFinancePaymentDraft(planId);
  return null;
};

export const saveFinancePaymentDraft = (
  planId: string,
  draft: FinancePaymentDraft,
) => {
  try {
    sessionStorage.setItem(draftStorageKey(planId), JSON.stringify(draft));
  } catch {}
};

// A changed proof keeps the payment's key and details, so a reload cannot resend the discarded proof.
export const dropFinancePaymentDraftProof = (planId: string) => {
  const draft = loadFinancePaymentDraft(planId);
  if (draft) saveFinancePaymentDraft(planId, { ...draft, proofUrl: undefined });
};

// shortcut: matches the API's message text, switch to an error reason field once the API exposes one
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
