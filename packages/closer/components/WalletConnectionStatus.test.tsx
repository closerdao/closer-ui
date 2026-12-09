import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { renderWithNextIntl } from '../test/utils';
import WalletConnectionStatus from './WalletConnectionStatus';

const PROFILE = '0x1111111111111111111111111111111111111111';
const OTHER = '0x2222222222222222222222222222222222222222';

const connectWallet = jest.fn(async () => null);
const switchNetwork = jest.fn(async () => undefined);
let mockWallet: Record<string, unknown>;
let mockUser: { _id: string; walletAddress?: string } | null;

jest.mock('../contexts/wallet/hooks', () => ({
  useWallet: () => ({ ...mockWallet, connectWallet, switchNetwork }),
}));
jest.mock('../contexts/auth', () => ({
  useAuth: () => ({ user: mockUser }),
}));
jest.mock('../utils/metrics', () => ({ logMetric: jest.fn() }));

const ready = {
  isConnecting: false,
  isWalletConnected: true,
  isCorrectNetwork: true,
  account: PROFILE,
};

beforeEach(() => {
  jest.clearAllMocks();
  mockUser = { _id: 'u1', walletAddress: PROFILE };
  mockWallet = { ...ready };
});

describe('WalletConnectionStatus', () => {
  it('offers to connect when no wallet is connected', async () => {
    mockWallet = { ...ready, isWalletConnected: false, account: null };
    renderWithNextIntl(<WalletConnectionStatus />);

    expect(
      screen.getByText('Connect your wallet to continue.'),
    ).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /connect/i }));
    expect(connectWallet).toHaveBeenCalled();
  });

  it('says it is waiting while the wallet connects and lets the guest ask again', async () => {
    mockWallet = { ...ready, isConnecting: true };
    renderWithNextIntl(<WalletConnectionStatus />);

    expect(screen.getByText(/Waiting for your wallet/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /connect/i }));
    expect(connectWallet).toHaveBeenCalled();
  });

  it('offers to switch on the wrong network', async () => {
    mockWallet = { ...ready, isCorrectNetwork: false };
    renderWithNextIntl(<WalletConnectionStatus />);

    expect(screen.getByText(/on another network/)).toBeInTheDocument();
    await userEvent.click(
      screen.getByRole('button', { name: /switch network/i }),
    );
    expect(switchNetwork).toHaveBeenCalled();
  });

  it('names both wallets when the connected one is not on the profile', () => {
    mockWallet = { ...ready, account: OTHER };
    renderWithNextIntl(<WalletConnectionStatus />);

    const alert = screen.getByRole('alert');
    expect(alert).toHaveTextContent('0x2222…2222');
    expect(alert).toHaveTextContent('0x1111…1111');
  });

  it('shows the connected wallet when ready', () => {
    renderWithNextIntl(<WalletConnectionStatus />);

    expect(screen.getByRole('status')).toHaveTextContent(
      'Connected with 0x1111…1111',
    );
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });
});
