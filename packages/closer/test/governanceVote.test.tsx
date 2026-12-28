import React from 'react';

import { act, fireEvent, screen, waitFor } from '@testing-library/react';

import {
  WalletDispatchContext,
  WalletStateContext,
} from '../contexts/wallet/hooks';
import ProposalDetailPage from '../pages/governance/[slug]';
import type { Proposal } from '../types';
import { renderWithNextIntl } from './utils';

const ADDRESS = '0x1111111111111111111111111111111111111111';
const USER_ID = 'u1';

const mockUser = { _id: USER_ID, roles: ['member'], walletAddress: ADDRESS };
const mockPlatform = {
  user: { findOne: () => undefined },
  proposal: { findOne: () => undefined },
};

jest.mock('../contexts/auth', () => ({ useAuth: () => ({ user: mockUser }) }));
jest.mock('../contexts/platform', () => ({
  usePlatform: () => ({ platform: mockPlatform }),
}));
jest.mock('../hooks/useConfig', () => ({ useConfig: () => ({}) }));
jest.mock('../hooks/useVotingPowerSupply', () => ({
  useVotingPowerSupply: () => ({ total: 0 }),
}));
jest.mock('../hooks/useVotingWeight', () => ({
  useVotingWeight: () => ({ votingWeight: 10 }),
}));
jest.mock('../components/Governance/ProposalComments', () => ({
  __esModule: true,
  default: () => null,
}));
jest.mock('../components/Governance/GovernanceConfetti', () => ({
  __esModule: true,
  default: () => null,
}));
jest.mock('../utils/users', () => ({
  loadUser: jest.fn(),
  fetchUser: jest.fn(),
}));
jest.mock('../utils/posthog', () => ({ trackEvent: jest.fn() }));
jest.mock('../utils/metrics', () => ({ logMetric: jest.fn() }));
jest.mock('../utils/proposals', () => ({
  castProposalVote: jest.fn(),
  refetchProposal: jest.fn(async () => undefined),
}));

const { trackEvent } = jest.requireMock('../utils/posthog');
const { castProposalVote } = jest.requireMock('../utils/proposals');

const proposal = {
  _id: 'p1',
  slug: 'p1',
  title: 'One',
  description: 'Text',
  status: 'active',
  createdBy: 'u2',
  votes: { yes: [], no: [], abstain: [] },
} as unknown as Proposal;

const requestSignature = jest.fn();
const connectWallet = jest.fn(async () => ADDRESS);

const page = (isWalletReady = true) => (
  <WalletStateContext.Provider
    value={{
      isWalletReady,
      isWalletConnected: isWalletReady,
      isCorrectNetwork: isWalletReady,
      account: isWalletReady ? ADDRESS : null,
    }}
  >
    <WalletDispatchContext.Provider value={{ requestSignature, connectWallet }}>
      <ProposalDetailPage proposal={proposal} proposalCreator={null} />
    </WalletDispatchContext.Provider>
  </WalletStateContext.Provider>
);

const submitButton = () => screen.getByRole('button', { name: 'Submit Vote' });

const pickVote = () => {
  fireEvent.click(screen.getByRole('button', { name: 'Use all' }));
  fireEvent.click(screen.getByRole('radio', { name: /yes/i }));
};

const submitVote = async () => {
  await act(async () => {
    fireEvent.click(submitButton());
  });
};

describe('voting on a proposal', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.spyOn(console, 'error').mockImplementation(() => {});
    requestSignature.mockResolvedValue({ signature: '0xsigned' });
    castProposalVote.mockResolvedValue({});
  });

  afterEach(() => jest.restoreAllMocks());

  it.each([
    ['declined', /declined in your wallet/i],
    ['session_gone', /connection has ended/i],
    ['not_approved', /disconnect it, connect it again/i],
    ['no_provider', /reload the page/i],
    ['not_loaded', /reload the page/i],
    ['other', /did not sign your vote/i],
  ])(
    'explains a %s signature, records why, and lets the voter try again',
    async (failure, text) => {
      requestSignature.mockResolvedValueOnce({ signature: null, failure });
      renderWithNextIntl(page());
      pickVote();
      await submitVote();

      expect(screen.getByRole('alert')).toHaveTextContent(text);
      expect(castProposalVote).not.toHaveBeenCalled();
      expect(trackEvent.mock.calls).toEqual([
        ['governance_vote_failed', { reason: failure }],
      ]);

      expect(submitButton()).toBeEnabled();
      await submitVote();
      expect(castProposalVote).toHaveBeenCalledTimes(1);
      expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    },
  );

  it('shows a message when signing throws', async () => {
    requestSignature.mockRejectedValueOnce(new Error('boom'));
    renderWithNextIntl(page());
    pickVote();
    await submitVote();

    expect(screen.getByRole('alert')).toHaveTextContent('boom');
    expect(submitButton()).toBeEnabled();
    expect(trackEvent.mock.calls).toEqual([
      ['governance_vote_failed', { reason: 'other' }],
    ]);
  });

  it('offers to connect again when the wallet drops out, then clears the message', async () => {
    requestSignature.mockResolvedValueOnce({
      signature: null,
      failure: 'session_gone',
    });
    const { rerender } = renderWithNextIntl(page());
    pickVote();
    await submitVote();

    rerender(page(false));
    expect(screen.getByRole('alert')).toHaveTextContent(
      /connection has ended/i,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Connect Wallet' }));
    expect(connectWallet).toHaveBeenCalledTimes(1);

    rerender(page());
    await waitFor(() =>
      expect(screen.queryByRole('alert')).not.toBeInTheDocument(),
    );
    expect(submitButton()).toBeEnabled();
  });

  it.each([
    ['missing_signature_or_vote', /missing required voting information/i],
    ['invalid_vote', /invalid vote option/i],
    ['proposal_not_active_for_voting', /not active for voting/i],
    ['voting_period_not_active', /voting period is not currently active/i],
    ['user_already_voted', /already voted/i],
    ['account_too_new', /24 hours old/i],
    ['no_voting_weight', /no voting weight/i],
    ['no_wallet_linked', /no wallet linked/i],
    ['invalid_vote_weight', /more than zero/i],
    ['vote_weight_exceeds_available', /more votes than you have left/i],
    ['vote_failed', /could not be recorded/i],
    ['Proposal not found', /proposal not found/i],
    ['User not found', /user not found/i],
  ])('gives the refusal %s its own text', async (code, text) => {
    castProposalVote.mockRejectedValueOnce(
      Object.assign(new Error(code), {
        response: { status: 400, data: { error: code } },
      }),
    );
    renderWithNextIntl(page());
    pickVote();
    await submitVote();

    expect(screen.getByRole('alert')).toHaveTextContent(text);
    expect(submitButton()).toBeEnabled();
    expect(trackEvent.mock.calls).toEqual([
      ['governance_vote_failed', { reason: code }],
    ]);
  });

  it('asks a signed-out voter to log in', async () => {
    castProposalVote.mockRejectedValueOnce(
      Object.assign(new Error('UNAUTHORIZED'), {
        response: { status: 401, data: { error: 'UNAUTHORIZED' } },
      }),
    );
    renderWithNextIntl(page());
    pickVote();
    await submitVote();

    expect(screen.getByRole('alert')).toHaveTextContent(/please log in/i);
    expect(trackEvent.mock.calls).toEqual([
      ['governance_vote_failed', { reason: 'unauthorized' }],
    ]);
  });

  it('never sends an unknown refusal text to analytics', async () => {
    castProposalVote.mockRejectedValueOnce(new Error(`odd ${ADDRESS}`));
    renderWithNextIntl(page());
    pickVote();
    await submitVote();

    expect(trackEvent.mock.calls).toEqual([
      ['governance_vote_failed', { reason: 'other' }],
    ]);
  });
});
