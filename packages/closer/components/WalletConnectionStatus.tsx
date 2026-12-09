import { useEffect, useRef } from 'react';

import { useTranslations } from 'next-intl';

import { useAuth } from '../contexts/auth';
import { getWalletConnectionState } from '../contexts/wallet/connectionState';
import { useWallet } from '../contexts/wallet/hooks';
import { getBlockchainNetworkName } from '../utils/blockchainNetwork';
import { logMetric } from '../utils/metrics';
import WalletDisplay from './display/walletDisplay';
import { Button } from './ui';

const WalletConnectionStatus = () => {
  const t = useTranslations();
  const { user } = useAuth();
  const {
    isConnecting,
    isWalletConnected,
    isCorrectNetwork,
    account,
    connectWallet,
    switchNetwork,
  } = useWallet();
  const state = getWalletConnectionState({
    isConnecting,
    isWalletConnected,
    isCorrectNetwork,
    account,
    profileWallet: user?.walletAddress,
  });

  const wasWalletConnectedRef = useRef(false);
  useEffect(() => {
    if (!isWalletConnected) {
      wasWalletConnectedRef.current = false;
      return;
    }
    if (wasWalletConnectedRef.current) return;
    wasWalletConnectedRef.current = true;
    void logMetric({
      event: 'wallet-connect-success',
      category: 'wallet',
      value: 'connect-success',
    });
  }, [isWalletConnected]);

  const address = (value?: string | null) => () => (
    <WalletDisplay address={value || ''} variant="inline" showCopy={false} />
  );

  if (state === 'connecting') {
    return (
      <p role="status" className="text-sm">
        {t('wallet_connecting')}
      </p>
    );
  }

  if (state === 'wrong_network') {
    return (
      <div role="status" className="flex flex-col gap-2 text-sm">
        <p>
          {t('wallet_wrong_network', { network: getBlockchainNetworkName() })}
        </p>
        <Button
          variant="secondary"
          size="small"
          isFullWidth={false}
          onClick={() => void switchNetwork()}
        >
          {t('wallet_switch_network')}
        </Button>
      </div>
    );
  }

  if (state === 'wrong_account') {
    return (
      <p role="alert" className="text-sm text-system-error">
        {t.rich('wallet_wrong_account', {
          connected: address(account),
          profile: address(user?.walletAddress),
        })}
      </p>
    );
  }

  if (state === 'ready') {
    return (
      <p role="status" className="text-sm">
        {t.rich('wallet_ready', { address: address(account) })}
      </p>
    );
  }

  return (
    <div role="status" className="flex flex-col gap-2 text-sm">
      <p>{t('wallet_connect_to_continue')}</p>
      <Button
        variant="secondary"
        size="small"
        isFullWidth={false}
        onClick={() => {
          void logMetric({
            event: 'wallet-connect-clicked',
            category: 'wallet',
            value: 'connect-click',
          });
          void connectWallet();
        }}
      >
        {t('wallet_not_connected_button')}
      </Button>
    </div>
  );
};

export default WalletConnectionStatus;
