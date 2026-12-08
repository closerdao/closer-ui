import { z } from 'zod';

import { UPLOAD_FILE_PATH } from '../constants';
import { FileUploadResult } from '../types/api';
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

// `/upload/file` answers a URL on the files CDN; without a usable NEXT_PUBLIC_CDN_URL any https URL passes, the API checks it.
const isUploadedProofUrl = (url: string) => {
  try {
    return url.startsWith(
      `${new URL(process.env.NEXT_PUBLIC_CDN_URL ?? '').origin}/`,
    );
  } catch {
    return url.startsWith('https://');
  }
};

const financePaymentDraft = z.object({
  idempotencyKey: z.uuid(),
  proofUrl: z.string().optional(),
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
    if (draft.success) {
      const { proofUrl, ...rest } = draft.data;
      if (!proofUrl || isUploadedProofUrl(proofUrl)) return draft.data;
      // A proof we cannot vouch for is re-picked; the key stays so a recorded payment is not sent twice.
      saveFinancePaymentDraft(planId, rest);
      return rest;
    }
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
