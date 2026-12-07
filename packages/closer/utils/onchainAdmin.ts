import {
  SafeProposalResult,
  TokenDistributionStatus,
  TokenUserResult,
} from '../types/onchainAdmin';
import { throwApiError, toApiError, trpc } from './trpc';

export const getDistributionBatches = async (
  chainId: number,
  saleIds: string,
): Promise<TokenDistributionStatus[]> => {
  return (await trpc.safe.distributionBatches
    .query({ chainId, saleIds })
    .catch(throwApiError)) as TokenDistributionStatus[];
};

export const getRecipients = async (params: {
  ids?: string;
  q?: string;
  limit?: number;
}): Promise<TokenUserResult[]> => {
  return (await trpc.onchainAdmin.recipients
    .query(params)
    .catch(throwApiError)) as TokenUserResult[];
};

type ProposeInput = Parameters<typeof trpc.safe.propose.mutate>[0];
type CreateBatchInput = Parameters<
  typeof trpc.safe.createDistributionBatch.mutate
>[0];
type SyncBatchesInput = Parameters<
  typeof trpc.safe.syncDistributionBatches.mutate
>[0];

// tRPC carries legacy's `code` and error details in `data.debug`; getApiErrorDetails reads them off an axios error body.
const throwOnchainError = (error: unknown): never => {
  const apiError = toApiError(error) as { response?: { data: object } };
  if (apiError.response) {
    Object.assign(
      apiError.response.data,
      (error as { data?: { debug?: object } }).data?.debug,
    );
  }
  throw Object.assign(apiError, { isAxiosError: true });
};

// Legacy `POST /safe/proposals`; resolves to its `results`.
export const postSafeProposal = async (
  input: ProposeInput,
): Promise<SafeProposalResult> => {
  return (await trpc.safe.propose
    .mutate(input)
    .catch(throwOnchainError)) as SafeProposalResult;
};

// Legacy `POST /safe/token-distribution-batches`; resolves to its `results`.
export const postDistributionBatch = async (input: CreateBatchInput) => {
  return trpc.safe.createDistributionBatch
    .mutate(input)
    .catch(throwOnchainError);
};

// Legacy `POST /safe/token-distribution-batches/sync`; resolves to its `results`.
export const postDistributionBatchSync = async (input: SyncBatchesInput) => {
  return trpc.safe.syncDistributionBatches
    .mutate(input)
    .catch(throwOnchainError);
};
