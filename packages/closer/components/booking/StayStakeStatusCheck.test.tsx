import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { TRPCClientError } from '@trpc/client';

import { trpcMock } from '../../test/trpcMock';
import { renderWithNextIntl } from '../../test/utils';
import type { Stay } from '../../types/stay';
import {
  hasPendingStayTokenStake,
  writePendingStayTokenStake,
} from '../../utils/stayTokenStakePendingStorage';
import { StayStakeStatusCheck } from './StayStakeStatusCheck';

let mockUser: Record<string, unknown> | null = null;

jest.mock('../../contexts/auth', () => ({
  useAuth: () => ({ user: mockUser }),
}));

jest.mock('../../utils/trpc', () =>
  require('../../test/trpcMock').mockTrpcModule(),
);

const mockStake = trpcMock.stay.stakeTokens.mutate;

const stay = {
  _id: 'stay-1',
  createdBy: 'guest-1',
  status: 'confirmed',
  useTokens: true,
  start: '2027-03-12T15:00:00.000Z',
  end: '2027-03-15T11:00:00.000Z',
} as Stay;

const badRequest = (message: string) =>
  new TRPCClientError(message, {
    result: {
      error: {
        message,
        code: -32600,
        data: { code: 'BAD_REQUEST', httpStatus: 400 },
      },
    },
  });

const checkButton = () =>
  screen.getByRole('button', { name: 'Check staking status' });

describe('StayStakeStatusCheck', () => {
  beforeEach(() => {
    process.env.NEXT_PUBLIC_FEATURE_WEB3_BOOKING = 'true';
    mockUser = { _id: 'guest-1', walletAddress: '0xabc' };
    window.sessionStorage.clear();
  });

  it('shows verified only after the server answers verified, and refreshes the stay', async () => {
    writePendingStayTokenStake('stay-1', '0xtx', '[]', 1);
    mockStake.mockResolvedValue({ booking: stay, verified: true });
    const onChecked = jest.fn().mockResolvedValue(null);
    renderWithNextIntl(
      <StayStakeStatusCheck stay={stay} onChecked={onChecked} />,
    );
    expect(screen.queryByText(/confirmed on the blockchain/)).toBeNull();

    await userEvent.click(checkButton());

    expect(mockStake).toHaveBeenCalledWith({
      id: 'stay-1',
      syncBookingAlreadyOnChain: true,
    });
    expect(
      await screen.findByText(
        'Your token stake is confirmed on the blockchain and recorded for this stay.',
      ),
    ).toBeInTheDocument();
    expect(onChecked).toHaveBeenCalled();
    expect(hasPendingStayTokenStake('stay-1')).toBe(false);
  });

  it('never shows verified from an answer that is not verified', async () => {
    mockStake.mockResolvedValue({ booking: stay, verified: false });
    renderWithNextIntl(
      <StayStakeStatusCheck stay={stay} onChecked={jest.fn()} />,
    );
    await userEvent.click(checkButton());

    expect(
      await screen.findByText(
        'We could not confirm your token stake. Try again in a moment.',
      ),
    ).toBeInTheDocument();
    expect(screen.queryByText(/confirmed on the blockchain/)).toBeNull();
  });

  it('names the missing nights in plain words and verifies on retry', async () => {
    mockStake
      .mockRejectedValueOnce(badRequest('Missing payments for 13/03-14/03'))
      .mockResolvedValueOnce({ booking: stay, verified: true });
    const onChecked = jest.fn().mockResolvedValue(null);
    renderWithNextIntl(
      <StayStakeStatusCheck stay={stay} onChecked={onChecked} />,
    );
    await userEvent.click(checkButton());

    expect(
      await screen.findByText(/Your tokens are not staked for 13\/03-14\/03/),
    ).toBeInTheDocument();
    expect(onChecked).not.toHaveBeenCalled();

    await userEvent.click(screen.getByRole('button', { name: 'Check again' }));

    expect(
      await screen.findByText(/confirmed on the blockchain/),
    ).toBeInTheDocument();
    expect(mockStake).toHaveBeenCalledTimes(2);
  });

  it('shows other server errors as the server words them', async () => {
    mockStake.mockRejectedValue(
      badRequest('These staked nights already pay for another stay.'),
    );
    renderWithNextIntl(
      <StayStakeStatusCheck stay={stay} onChecked={jest.fn()} />,
    );
    await userEvent.click(checkButton());

    expect(
      await screen.findByText(
        'These staked nights already pay for another stay.',
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Check again' }),
    ).toBeInTheDocument();
  });

  it('tells the guest the stake may have gone through when no answer came back', async () => {
    mockStake.mockRejectedValue(
      new TRPCClientError('Failed to fetch', { cause: new TypeError('x') }),
    );
    renderWithNextIntl(
      <StayStakeStatusCheck stay={stay} onChecked={jest.fn()} />,
    );
    await userEvent.click(checkButton());

    expect(
      await screen.findByText(/Your stake may still have gone through/),
    ).toBeInTheDocument();
  });

  it('offers the check for a stake left pending before a reload', () => {
    writePendingStayTokenStake('stay-1', '0xtx', '[[2027,72]]', 1);
    renderWithNextIntl(
      <StayStakeStatusCheck stay={stay} onChecked={jest.fn()} />,
    );

    expect(
      screen.getByText(/A token stake from your last visit is not confirmed/),
    ).toBeInTheDocument();
    expect(checkButton()).toBeEnabled();
    expect(mockStake).not.toHaveBeenCalled();
  });

  it.each([
    ['no wallet on the profile', { _id: 'guest-1' }, stay],
    ['someone else', { _id: 'other', walletAddress: '0xabc' }, stay],
    [
      'a stay paid in fiat',
      { _id: 'guest-1', walletAddress: '0xabc' },
      { ...stay, useTokens: false },
    ],
    [
      'a draft',
      { _id: 'guest-1', walletAddress: '0xabc' },
      { ...stay, status: 'draft' },
    ],
  ])('is hidden for %s', (_label, user, target) => {
    mockUser = user;
    renderWithNextIntl(
      <StayStakeStatusCheck stay={target as Stay} onChecked={jest.fn()} />,
    );
    expect(
      screen.queryByRole('button', { name: 'Check staking status' }),
    ).toBeNull();
  });
});
