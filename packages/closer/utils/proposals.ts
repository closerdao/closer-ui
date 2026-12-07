import { useCallback, useState } from 'react';

import { List, fromJS } from 'immutable';

import type { Proposal } from '../types/proposal';
import { throwApiError, trpc, trpcFor } from './trpc';
import { VotingPowerSupply, parseWalletSums } from './votingPower.helpers';

type CreateInput = Parameters<typeof trpc.proposal.create.mutate>[0];
type UpdateInput = Parameters<typeof trpc.proposal.update.mutate>[0]['data'];
type VoteInput = Omit<Parameters<typeof trpc.proposal.vote.mutate>[0], 'id'>;
type PublishInput = Omit<
  Parameters<typeof trpc.proposal.publish.mutate>[0],
  'id'
>;

// `{}` stands for a proposal the caller cannot read.
export const fetchProposals = async (limit: number): Promise<Proposal[]> => {
  const results = await trpc.proposal.list
    .query({ limit })
    .catch(throwApiError);
  return results as Proposal[];
};

// For a server render, with its cookie token.
export const fetchProposal = async (
  idOrSlug: string,
  options: { token: string | undefined },
): Promise<Proposal> => {
  const result = await trpcFor(options.token)
    .proposal.get.query({ idOrSlug })
    .catch(throwApiError);
  return result as Proposal;
};

export const refetchProposal = async (
  slug: string,
): Promise<Proposal | undefined> => {
  const result = await trpc.proposal.get
    .query({ idOrSlug: slug })
    .catch(() => undefined);
  return result as Proposal | undefined;
};

// The governance list, Immutable, in local state.
export const useProposals = () => {
  const [trpcProposals, setTrpcProposals] = useState<List<any>>();
  const [isTrpcLoading, setIsTrpcLoading] = useState(false);

  const loadProposals = useCallback(async () => {
    setIsTrpcLoading(true);
    try {
      const results = await trpc.proposal.list.query({ sortBy: '-created' });
      setTrpcProposals(fromJS(results) as List<any>);
    } catch {
      // A failed read keeps the last list.
    } finally {
      setIsTrpcLoading(false);
    }
  }, []);

  return {
    proposals: trpcProposals,
    isLoading: isTrpcLoading,
    loadProposals,
  };
};

export const createProposal = async (
  data: CreateInput & Record<string, unknown>,
): Promise<void> => {
  await trpc.proposal.create.mutate(data).catch(throwApiError);
};

export const updateProposal = async (
  id: string,
  data: UpdateInput,
): Promise<Proposal | undefined> => {
  const result = await trpc.proposal.update
    .mutate({ idOrSlug: id, data })
    .catch(throwApiError);
  return result as Proposal;
};

export const castProposalVote = async (id: string, data: VoteInput) => {
  return trpc.proposal.vote.mutate({ id, ...data }).catch(throwApiError);
};

// Wrapped as `{ proposal }`, the shape callers read.
export const publishProposal = async (
  id: string,
  data: PublishInput,
): Promise<{ proposal: Proposal }> => {
  const proposal = await trpc.proposal.publish
    .mutate({ id, ...data })
    .catch(throwApiError);
  return { proposal: proposal as Proposal };
};

// Wrapped as `{ proposal }`, the shape callers read.
export const finalizeProposalResult = async (
  id: string,
): Promise<{ proposal: Proposal }> => {
  const proposal = await trpc.proposal.finalize
    .mutate({ id })
    .catch(throwApiError);
  return { proposal: proposal as Proposal };
};

// parseWalletSums reads a `{ results }` body.
export const fetchVotingPowerSupply = async (): Promise<VotingPowerSupply> => {
  const results = await trpc.proposal.votingPowerSupply
    .query()
    .catch(throwApiError);
  return parseWalletSums({ results });
};
