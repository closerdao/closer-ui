import { throwApiError, trpc } from './trpc';

export type AffiliateResult = {
  userId: string;
  affiliate: string | null;
  affiliateApplication: Record<string, unknown> | null;
};

// `reason` plus the form's free-form answers.
export const submitAffiliateApplication = async (
  answers: { reason: string } & Record<string, unknown>,
): Promise<AffiliateResult> => {
  return trpc.affiliate.submitApplication.mutate(answers).catch(throwApiError);
};

export const approveAffiliate = async (
  userId: string,
): Promise<AffiliateResult> => {
  return trpc.affiliate.approve.mutate({ userId }).catch(throwApiError);
};

// Declines an application or ends an affiliate.
export const removeAffiliate = async (
  userId: string,
): Promise<AffiliateResult> => {
  return trpc.affiliate.remove.mutate({ userId }).catch(throwApiError);
};
