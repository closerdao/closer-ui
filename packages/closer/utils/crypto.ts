import { createHash } from 'crypto';

import { toHex } from './proposalProofs';

/**
 * Creates a SHA-256 hash of the input string
 */
export const createHashFromString = (input: string): string => {
  return createHash('sha256').update(input).digest('hex');
};

/**
 * Creates a signature hash for a proposal by hashing the description
 */
export const createProposalSignatureHash = (description: string): string => {
  return createHashFromString(description);
};

export const createVoteNonce = (): string =>
  toHex(crypto.getRandomValues(new Uint8Array(16)).buffer);

/**
 * The exact text the wallet signs for a vote; the API rebuilds it to check the signature
 */
export const buildVoteMessage = ({
  id,
  vote,
  votingWeight,
  nonce,
}: {
  id: string;
  vote: 'yes' | 'no' | 'abstain';
  votingWeight: number;
  nonce: string;
}): string =>
  `I am voting ${vote} with ${votingWeight} votes on proposal ${id}.\n\nNonce: ${nonce}`;
