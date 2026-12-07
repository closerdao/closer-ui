import { useCallback, useState } from 'react';

import { List, fromJS } from 'immutable';

import type { Proposal } from '../types/proposal';
import { throwApiError, trpc, trpcFor } from './trpc';
import { VotingPowerSupply, parseWalletSums } from './votingPower.helpers';

type Platform = Record<string, any>;

type CreateInput = Parameters<typeof trpc.proposal.create.mutate>[0];
type UpdateInput = Parameters<typeof trpc.proposal.update.mutate>[0]['data'];
type VoteInput = Omit<Parameters<typeof trpc.proposal.vote.mutate>[0], 'id'>;
type PublishInput = Omit<
  Parameters<typeof trpc.proposal.publish.mutate>[0],
  'id'
>;

// Legacy `GET /proposal?limit=N`; `{}` stands for a proposal the caller cannot read.
export const fetchProposals = async (limit: number): Promise<Proposal[]> => {
  const results = await trpc.proposal.list
    .query({ limit })
    .catch(throwApiError);
  return results as Proposal[];
};

// Legacy `GET /proposal/:search` for a server render, with its cookie token.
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
  platform: Platform,
  slug: string,
): Promise<Proposal | undefined> => {
  const result = await trpc.proposal.get
    .query({ idOrSlug: slug })
    .catch(() => undefined);
  return result as Proposal | undefined;
};

// No-op: nothing reads the store and ProposalList loads on mount.
export const refreshProposalCache = (platform: Platform, slug?: string) => {};

// The governance list, Immutable, in local state.
export const useProposals = (platform: Platform) => {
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
  }, [platform?.proposal]);

  return {
    proposals: trpcProposals,
    isLoading: isTrpcLoading,
    loadProposals,
  };
};

export const createProposal = async (
  platform: Platform,
  data: CreateInput & Record<string, unknown>,
): Promise<void> => {
  await trpc.proposal.create.mutate(data).catch(throwApiError);
};

export const updateProposal = async (
  platform: Platform,
  id: string,
  data: UpdateInput,
): Promise<Proposal | undefined> => {
  const result = await trpc.proposal.update
    .mutate({ idOrSlug: id, data })
    .catch(throwApiError);
  return result as Proposal;
};

// Legacy `POST /proposals/:id/vote`: `{message, vote, results, userVote}`.
export const castProposalVote = async (id: string, data: VoteInput) => {
  return trpc.proposal.vote.mutate({ id, ...data }).catch(throwApiError);
};

// Legacy `POST /proposals/:id/publish` answers `{proposal}`; the procedure answers the proposal.
export const publishProposal = async (
  id: string,
  data: PublishInput,
): Promise<{ proposal: Proposal }> => {
  const proposal = await trpc.proposal.publish
    .mutate({ id, ...data })
    .catch(throwApiError);
  return { proposal: proposal as Proposal };
};

// Legacy `POST /proposals/:id/finalize` answers `{proposal}`; the procedure answers the proposal.
export const finalizeProposalResult = async (
  id: string,
): Promise<{ proposal: Proposal }> => {
  const proposal = await trpc.proposal.finalize
    .mutate({ id })
    .catch(throwApiError);
  return { proposal: proposal as Proposal };
};

// Legacy `GET /sum/user/wallet` answers `{results: {tdf, presence, sweat}}`.
export const fetchVotingPowerSupply = async (): Promise<VotingPowerSupply> => {
  const results = await trpc.proposal.votingPowerSupply
    .query()
    .catch(throwApiError);
  return parseWalletSums({ results });
};
