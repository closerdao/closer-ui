import type { FinanceApplicationCreateRequest } from '../types/subscriptions';
import type { TokenGraphResponse } from '../types/token';
import { throwApiError, trpc } from './trpc';

type FinancedPlan = Awaited<ReturnType<typeof trpc.token.cancelFinance.mutate>>;

type TokenStats = Awaited<ReturnType<typeof trpc.token.stats.query>>;

// `tokenHolders` is null where the explorer count is unparseable.
export const fetchTokenStats = async (): Promise<TokenStats> => {
  return trpc.token.stats.query().catch(throwApiError);
};

export const fetchTokenGraph = async (): Promise<TokenGraphResponse> => {
  return trpc.token.graph.query().catch(throwApiError);
};

export type FinanceDistributionRequest = {
  amount: number;
  txHash: string;
  date?: string;
};

// The server prices the plan, so the UI's `downPaymentAmount` and `aprPercent` are dropped.
export const applyForFinance = async (
  body: FinanceApplicationCreateRequest,
): Promise<{ status: 'success'; memoCode: string }> => {
  return trpc.token.applyForFinance
    .mutate({
      tokensToFinance: body.tokensToFinance,
      totalToPayInFiat: body.totalToPayInFiat,
      iban: body.iban,
      durationInMonths: body.durationInMonths,
      monthlyPaymentAmount: body.monthlyPaymentAmount,
      isCitizenApplication: body.isCitizenApplication,
      why: body.why,
    })
    .catch(throwApiError);
};

// Resolves the plan, `{}` where the caller may not read it.
export const cancelFinance = async (
  id: string,
  reason: string,
): Promise<FinancedPlan> => {
  return trpc.token.cancelFinance.mutate({ id, reason }).catch(throwApiError);
};

export const distributeFinanced = async (
  id: string,
  body: FinanceDistributionRequest,
): Promise<FinancedPlan> => {
  return trpc.token.distributeFinanced
    .mutate({ id, ...body })
    .catch(throwApiError);
};

type BankTransferApplicationInput = Parameters<
  typeof trpc.token.bankTransferApplication.mutate
>[0];

export const postBankTransferApplication = async (
  body: BankTransferApplicationInput,
): Promise<{ status?: string; memoCode?: unknown }> => {
  return trpc.token.bankTransferApplication.mutate(body).catch(throwApiError);
};

export const confirmTokenDistribution = async (body: {
  saleId: string;
  txHash: string;
}): Promise<boolean> => {
  await trpc.token.confirmDistribution.mutate(body).catch(throwApiError);
  return true;
};
