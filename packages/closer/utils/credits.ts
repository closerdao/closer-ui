import { throwApiError, throwApiErrorWithLegacy404, trpc } from './trpc';

type AwardBatchInput = Parameters<typeof trpc.credit.awardBatch.mutate>[0];
type ClaimInput = Parameters<typeof trpc.credit.claimOnboarding.mutate>[0];

export type ReferralCredit = { amount: number };

// Callers still pass `cache: false`, which only the legacy GET cache read.
export const fetchCreditsBalance = async (
  _options: { cache?: false } = {},
): Promise<unknown> => {
  return trpc.credit.balance.query().catch(throwApiError);
};

// `startDate` may be a Date.
export const fetchCreditsAvailability = async (input: {
  startDate: string | Date;
  creditsAmount: number;
  minCreditsAmount: number;
}): Promise<boolean> => {
  return trpc.credit.availability
    .mutate({ ...input, startDate: new Date(input.startDate).toISOString() })
    .catch(throwApiError);
};

export const claimOnboardingCredits = async (
  input: ClaimInput,
): Promise<Record<string, unknown> | undefined> => {
  return trpc.credit.claimOnboarding.mutate(input).catch(throwApiError);
};

export const awardCreditsBatch = async (
  input: AwardBatchInput,
): Promise<void> => {
  await trpc.credit.awardBatch.mutate(input).catch(throwApiError);
};

// The user's referral credits, optionally within a `created` range.
export const fetchReferralCredits = async (
  userId: string,
  created?: { from: string; to: string },
): Promise<ReferralCredit[]> => {
  const results = await trpc.credit.list
    .query({
      userId,
      source: 'referral',
      ...(created && { createdFrom: created.from, createdTo: created.to }),
    })
    .catch(throwApiError);
  // A credit the caller cannot read comes back as `{}`.
  return results.filter(
    (row): row is Extract<typeof row, { amount?: unknown }> & ReferralCredit =>
      'amount' in row,
  );
};

type PayInput = Parameters<typeof trpc.credit.pay.mutate>[0];
type ConfirmInput = Parameters<typeof trpc.credit.confirmPayment.mutate>[0];
export type CreditsPayment = {
  paymentIntent: { id: string; status: string; client_secret: string };
};

export const postCreditsPayment = async (
  input: PayInput,
): Promise<CreditsPayment> => {
  return (await trpc.credit.pay
    .mutate(input)
    .catch(throwApiError)) as unknown as CreditsPayment;
};

export const postCreditsPaymentConfirmation = async (
  input: ConfirmInput,
): Promise<boolean> => {
  await trpc.credit.confirmPayment
    .mutate(input)
    .catch(throwApiErrorWithLegacy404);
  return true;
};
