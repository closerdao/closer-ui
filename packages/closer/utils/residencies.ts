import type {
  ResidencyAgreement,
  ResidencyAgreementStatus,
  ResidencyAgreementSubmission,
} from '../types/residency';
import { throwApiError, trpc } from './trpc';

export type ResidencyListParams = {
  limit?: number;
  status?: ResidencyAgreementStatus;
  mine?: boolean;
};

export const fetchResidencyAgreements = async (
  params: ResidencyListParams,
): Promise<ResidencyAgreement[]> => {
  const results = await trpc.residency.list.query(params).catch(throwApiError);
  return results as unknown as ResidencyAgreement[];
};

export const applyForResidency = async (
  submission: ResidencyAgreementSubmission,
) => {
  return trpc.residency.submitApplication
    .mutate({ ...submission })
    .catch(throwApiError);
};

export const approveResidency = async (id: string) => {
  return trpc.residency.approve.mutate({ id }).catch(throwApiError);
};

export const cancelResidency = async (id: string, reason?: string) => {
  return trpc.residency.cancel
    .mutate(reason ? { id, reason } : { id })
    .catch(throwApiError);
};
