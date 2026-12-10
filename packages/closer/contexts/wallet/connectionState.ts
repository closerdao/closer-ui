export type WalletConnectionState =
  | 'not_connected'
  | 'connecting'
  | 'wrong_network'
  | 'wrong_account'
  | 'ready';

export const getWalletConnectionState = ({
  isConnecting,
  isWalletConnected,
  isCorrectNetwork,
  account,
  profileWallet,
}: {
  isConnecting?: boolean;
  isWalletConnected: boolean;
  isCorrectNetwork: boolean;
  account?: string | null;
  profileWallet?: string | null;
}): WalletConnectionState => {
  if (isConnecting) return 'connecting';
  // Connecting is also how a wallet gets linked to a profile that has none.
  if (!isWalletConnected || !account || !profileWallet) return 'not_connected';
  if (!isCorrectNetwork) return 'wrong_network';
  if (account.toLowerCase() !== profileWallet.toLowerCase())
    return 'wrong_account';
  return 'ready';
};
