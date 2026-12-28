import type { Web3Provider } from '@ethersproject/providers';

import type { SignatureResult } from './signFailure';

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
  library: Web3Provider | null;
}

export interface WalletActionsValue {
  connectWallet: () => Promise<string | null>;
  switchNetwork: () => Promise<void>;
  updateWalletBalance: () => void;
  signMessage: (msg: string, accountId: string) => Promise<string | null>;
  /** `signMessage`, with the reason when there is no signature. */
  requestSignature: (
    msg: string,
    accountId: string,
  ) => Promise<SignatureResult>;
}
