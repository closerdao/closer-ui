import type { User } from '../contexts/auth/types';
import { throwApiError, trpc } from './trpc';

export type CitizenApplyResult = { status: string };

export type HasStayedMinDurationResult = {
  hasStayedForMinDuration: boolean;
  totalNights: number;
  minStayDuration: number;
};

export type IsVouchedResult = { isVouched: boolean };

export type VouchResult = { results: { user: User } };

// A refusal rejects as a 400 with `response.data.error`.
export const submitCitizenApplication =
  async (): Promise<CitizenApplyResult> => {
    return trpc.citizenship.submitApplication.mutate().catch(throwApiError);
  };

// Stamps `citizenship.appliedAt` on the first save.
export const saveCitizenWhy = async (
  why: string,
): Promise<CitizenApplyResult> => {
  return trpc.citizenship.saveWhy.mutate({ why }).catch(throwApiError);
};

export type CitizenFunnelInput = Parameters<
  typeof trpc.citizenship.funnel.query
>[0];

// The citizens dashboard: stage counts, citizen headcount and one tab's rows.
export const fetchCitizenFunnel = (input: CitizenFunnelInput) =>
  trpc.citizenship.funnel.query(input).catch(throwApiError);

export const fetchHasStayedMinDuration =
  async (): Promise<HasStayedMinDurationResult> => {
    return trpc.citizenship.hasStayedMinDuration.query().catch(throwApiError);
  };

export const fetchIsVouched = async (): Promise<IsVouchedResult> => {
  return trpc.citizenship.isVouched.query().catch(throwApiError);
};

export const vouchForUser = async (
  userId: string,
  message: string,
): Promise<VouchResult> => {
  const { user } = await trpc.citizenship.vouch
    .mutate({ userId, message })
    .catch(throwApiError);
  return { results: { user: user as unknown as User } };
};

export const updateVouchForUser = async (
  userId: string,
  message: string,
): Promise<VouchResult> => {
  const { user } = await trpc.citizenship.updateVouch
    .mutate({ userId, message })
    .catch(throwApiError);
  return { results: { user: user as unknown as User } };
};

export const removeVouchForUser = async (
  userId: string,
): Promise<VouchResult> => {
  const { user } = await trpc.citizenship.removeVouch
    .mutate({ userId })
    .catch(throwApiError);
  return { results: { user: user as unknown as User } };
};
