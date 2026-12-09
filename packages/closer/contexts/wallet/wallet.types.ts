import type { Web3Provider } from '@ethersproject/providers';

export interface WalletStateValue {
  isWalletConnected: boolean;
  isConnecting: boolean;
  isWalletReady: boolean;
  isCorrectNetwork: boolean;
  hasSameConnectedAccount: boolean;
  account: string | null;
  balanceTotal: number | null;
  balanceAvailable: number | null;
  balanceCeurAvailable: number | null;
  balanceCeloAvailable: number | null;
  balanceNativeAvailable: number | null;
  proofOfPresence: number | null;
  bookedDates: unknown[] | undefined;
  error: unknown;
  library: Web3Provider | null;
  chainId: number | string | undefined;
}

export interface WalletActionsValue {
  connectWallet: () => Promise<string | null>;
  switchNetwork: () => Promise<void>;
  updateWalletBalance: () => void;
  updateCeurBalance: () => void;
  updateCeloBalance: () => void;
  refetchBookingDates: () => void;
  signMessage: (msg: string, accountId: string) => Promise<string | null>;
}
