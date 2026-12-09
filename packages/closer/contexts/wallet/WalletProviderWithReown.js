import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';

import { Web3Provider } from '@ethersproject/providers';
import {
  useAppKit,
  useAppKitAccount,
  useAppKitNetwork,
  useAppKitProvider,
  useAppKitState,
} from '@reown/appkit/react';
import { BigNumber } from 'ethers';
import useSWR from 'swr';

import { celoMainnet, celoSepolia } from '../../appkit';
import { blockchainConfig } from '../../config_blockchain';
import { walletNonce } from '../../utils/auth';
import {
  fetcher,
  formatBigNumberForDisplay,
  multiFetcher,
} from '../../utils/blockchain';
import { logMetric } from '../../utils/metrics';
import { linkWallet } from '../../utils/user';
import { useAuth } from '../auth';
import { WalletDispatchContext, WalletStateContext } from './hooks';

const {
  BLOCKCHAIN_DAO_DIAMOND_ADDRESS,
  BLOCKCHAIN_DAO_TOKEN,
  BLOCKCHAIN_DAO_TOKEN_ABI,
  BLOCKCHAIN_DIAMOND_ABI,
  BLOCKCHAIN_NETWORK_ID,
  BLOCKCHAIN_CEUR_TOKEN,
  BLOCKCHAIN_CELO_TOKEN,
  BLOCKCHAIN_NATIVE_TOKEN,
  BLOCKCHAIN_PRESENCE_ABI,
  BLOCKCHAIN_PRESENCE_TOKEN,
} = blockchainConfig;

const WalletProviderInner = ({ children }) => {
  const getTargetNetwork = () => {
    if (BLOCKCHAIN_NETWORK_ID === 11142220) return celoSepolia;
    return celoMainnet;
  };

  const { open } = useAppKit();
  const { address, isConnected } = useAppKitAccount();
  const { chainId, switchNetwork: appKitSwitchNetwork } = useAppKitNetwork();
  const { walletProvider } = useAppKitProvider('eip155');
  const { open: isAppKitModalOpen } = useAppKitState();
  const { user, refetchUser } = useAuth();

  const [error, setError] = useState(null);
  const [isConnecting, setIsConnecting] = useState(false);
  const connectCallRef = useRef(0);

  const connectResolveRef = useRef(null);
  const connectFinalizeRef = useRef(null);
  const connectPromiseRef = useRef(null);
  const connectTimeoutRef = useRef(null);

  const account = address || null;
  const isWalletConnected = isConnected;

  const wasWalletConnectedRef = useRef(false);
  useEffect(() => {
    if (isWalletConnected && !wasWalletConnectedRef.current) {
      void logMetric({
        event: 'wallet-connect-success',
        category: 'wallet',
        value: 'connect-success',
      });
    }
    wasWalletConnectedRef.current = isWalletConnected;
  }, [isWalletConnected]);

  const library = useMemo(() => {
    if (!walletProvider) return null;
    try {
      return new Web3Provider(walletProvider);
    } catch (e) {
      console.error('[WalletProvider] Failed to create Web3Provider:', e);
      return null;
    }
  }, [walletProvider, chainId]);

  const isCorrectNetwork = Number(BLOCKCHAIN_NETWORK_ID) === Number(chainId);
  const hasSameConnectedAccount =
    user?.walletAddress?.toLowerCase() === account?.toLowerCase();

  const [isWalletReady, setIsWalletReady] = useState(false);

  useEffect(() => {
    setIsWalletReady(
      isWalletConnected && isCorrectNetwork && hasSameConnectedAccount,
    );
  }, [chainId, isWalletConnected, account, error, user?.walletAddress]);

  useEffect(() => {
    if (isConnected && address && connectResolveRef.current) {
      const finalize = connectFinalizeRef.current;
      if (finalize) {
        finalize(address);
      }
    }
  }, [isConnected, address]);

  const modalCloseTimerRef = useRef(null);
  useEffect(() => {
    if (!isAppKitModalOpen && !isConnected && connectResolveRef.current) {
      modalCloseTimerRef.current = setTimeout(() => {
        if (connectResolveRef.current && !isConnected) {
          const finalize = connectFinalizeRef.current;
          if (finalize) {
            finalize(null);
          }
        }
      }, 1500);
    }
    return () => {
      if (modalCloseTimerRef.current) {
        clearTimeout(modalCloseTimerRef.current);
        modalCloseTimerRef.current = null;
      }
    };
  }, [isAppKitModalOpen, isConnected]);

  const { data: balanceDAOToken, mutate: updateWalletBalance } = useSWR(
    library && account
      ? [BLOCKCHAIN_DAO_TOKEN.address, 'balanceOf', account]
      : null,
    {
      fetcher: fetcher(library, BLOCKCHAIN_DAO_TOKEN_ABI),
      fallbackData: null,
    },
  );

  const { data: balanceCeurToken, mutate: updateCeurBalance } = useSWR(
    library && account
      ? [BLOCKCHAIN_CEUR_TOKEN.address, 'balanceOf', account]
      : null,
    {
      fetcher: fetcher(library, BLOCKCHAIN_DAO_TOKEN_ABI),
      fallbackData: BigNumber.from(0),
    },
  );

  const { data: balanceCeloToken, mutate: updateCeloBalance } = useSWR(
    library && account
      ? [BLOCKCHAIN_CELO_TOKEN.address, 'balanceOf', account]
      : null,
    {
      fetcher: fetcher(library, BLOCKCHAIN_DAO_TOKEN_ABI),
      fallbackData: BigNumber.from(0),
    },
  );

  const { data: nativeBalance } = useSWR(
    library && account ? [library, account, 'nativeBalance'] : null,
    {
      fetcher: ([lib, acc]) => lib.getBalance(acc),
      fallbackData: BigNumber.from(0),
    },
  );

  const { data: stakedBalanceOf } = useSWR(
    library && account
      ? [BLOCKCHAIN_DAO_DIAMOND_ADDRESS, 'stakedBalanceOf', account]
      : null,
    {
      fetcher: fetcher(library, BLOCKCHAIN_DIAMOND_ABI),
      fallbackData: BigNumber.from(0),
    },
  );

  const { data: unlockedStake } = useSWR(
    library && account
      ? [BLOCKCHAIN_DAO_DIAMOND_ADDRESS, 'unlockedStake', account]
      : null,
    {
      fetcher: fetcher(library, BLOCKCHAIN_DIAMOND_ABI),
      fallbackData: BigNumber.from(0),
    },
  );

  const { data: balancePresence } = useSWR(
    library && account
      ? [BLOCKCHAIN_PRESENCE_TOKEN.address, 'balanceOf', account]
      : null,
    {
      fetcher: fetcher(library, BLOCKCHAIN_PRESENCE_ABI),
      fallbackData: BigNumber.from(0),
    },
  );

  const { data: activatedBookingYears } = useSWR(
    library ? [BLOCKCHAIN_DAO_DIAMOND_ADDRESS, 'getAccommodationYears'] : null,
    {
      fetcher: fetcher(library, BLOCKCHAIN_DIAMOND_ABI),
    },
  );
  const { data: bookedDates, mutate: refetchBookingDates } = useSWR(
    library && activatedBookingYears && account
      ? [
          activatedBookingYears.map(([year]) => [
            BLOCKCHAIN_DAO_DIAMOND_ADDRESS,
            'getAccommodationBookings',
            account,
            year,
          ]),
        ]
      : null,
    {
      fetcher: multiFetcher(library, BLOCKCHAIN_DIAMOND_ABI),
    },
  );

  const safeRefetchBookingDates = refetchBookingDates || (() => {});

  const balanceTotal = formatBigNumberForDisplay(
    (balanceDAOToken || BigNumber.from(0)).add(stakedBalanceOf),
    BLOCKCHAIN_DAO_TOKEN.decimals,
  );
  const balanceAvailable = formatBigNumberForDisplay(
    (balanceDAOToken || BigNumber.from(0)).add(unlockedStake),
    BLOCKCHAIN_DAO_TOKEN.decimals,
  );
  const balanceCeurAvailable = formatBigNumberForDisplay(
    balanceCeurToken,
    BLOCKCHAIN_CEUR_TOKEN.decimals,
  );
  const balanceCeloAvailable = formatBigNumberForDisplay(
    balanceCeloToken,
    BLOCKCHAIN_CELO_TOKEN.decimals,
  );
  const balanceNativeAvailable = formatBigNumberForDisplay(
    nativeBalance,
    BLOCKCHAIN_NATIVE_TOKEN.decimals,
  );
  const proofOfPresence = formatBigNumberForDisplay(
    balancePresence,
    BLOCKCHAIN_PRESENCE_TOKEN.decimals,
  );

  const getErrorCode = (err) => {
    if (!err) return null;

    const code = Number(err?.code);
    if (!Number.isNaN(code) && code !== 0) return code;

    const nested =
      getErrorCode(err?.cause) ||
      getErrorCode(err?.error) ||
      getErrorCode(err?.data?.originalError) ||
      getErrorCode(err?.originalError);
    if (nested) return nested;

    const message = `${err?.message || ''} ${err?.stack || ''}`;
    if (message.includes('4902') || message.includes('Unrecognized chain ID')) {
      return 4902;
    }

    return null;
  };

  const ensureTargetNetwork = useCallback(async () => {
    const targetNetwork = getTargetNetwork();

    if (Number(chainId) === Number(targetNetwork.id)) {
      setError(null);
      return;
    }

    const provider = walletProvider?.request
      ? walletProvider
      : typeof window !== 'undefined' && window.ethereum?.request
        ? window.ethereum
        : null;

    if (!provider?.request) {
      throw new Error('No EIP-1193 provider available for network switch');
    }

    const chainIdHex = `0x${Number(targetNetwork.id).toString(16)}`;

    try {
      await provider.request({
        method: 'wallet_switchEthereumChain',
        params: [{ chainId: chainIdHex }],
      });
    } catch (switchError) {
      const errorCode = getErrorCode(switchError);

      if (errorCode === 4902) {
        await provider.request({
          method: 'wallet_addEthereumChain',
          params: [
            {
              chainId: chainIdHex,
              chainName: targetNetwork.name,
              nativeCurrency: targetNetwork.nativeCurrency,
              rpcUrls: targetNetwork?.rpcUrls?.default?.http || [],
              blockExplorerUrls: targetNetwork?.blockExplorers?.default?.url
                ? [targetNetwork.blockExplorers.default.url]
                : [],
            },
          ],
        });

        await provider.request({
          method: 'wallet_switchEthereumChain',
          params: [{ chainId: chainIdHex }],
        });
      } else {
        throw switchError;
      }
    }

    try {
      await appKitSwitchNetwork(targetNetwork);
    } catch {
      // no-op
    }

    setError(null);
  }, [chainId, walletProvider, appKitSwitchNetwork]);

  // Callers capture signMessage before AppKit connects, so read the provider at call time.
  const walletProviderRef = useRef(walletProvider);
  useLayoutEffect(() => {
    walletProviderRef.current = walletProvider;
  }, [walletProvider]);

  const signMessage = useCallback(async (msg, accountId) => {
    const provider = walletProviderRef.current;
    if (!provider) {
      console.error('[signMessage] No wallet provider available');
      return null;
    }
    try {
      const signedMessage = await provider.request({
        method: 'personal_sign',
        params: [msg, accountId],
      });
      return signedMessage;
    } catch (e) {
      console.error(e);
      return null;
    }
  }, []);

  const linkWalletWithUser = async (accountId, currentUser) => {
    if (!currentUser || !currentUser._id) {
      console.error(
        '[linkWalletWithUser] User object or user._id is not available. Cannot link wallet.',
      );
      return null;
    }
    if (!accountId) {
      console.error(
        '[linkWalletWithUser] accountId not provided. Cannot link wallet.',
      );
      return null;
    }
    try {
      const { nonce } = await walletNonce(accountId);
      const message = `Signing in with code ${nonce}`;
      const signedMessage = await signMessage(message, accountId);
      if (!signedMessage) {
        console.error('[linkWalletWithUser] Failed to sign message.');
        return null;
      }
      const userUpdated = await linkWallet({
        signedMessage,
        walletAddress: accountId,
        message,
      });
      await refetchUser();
      return userUpdated;
    } catch (error) {
      console.error(
        '[linkWalletWithUser] Error during API call to link wallet:',
        error,
      );
      return null;
    }
  };

  const connectAndLink = useCallback(async () => {
    try {
      if (isConnected && address) {
        if (user && user._id && !user.walletAddress) {
          await linkWalletWithUser(address, user);
        }
        return address;
      }

      if (connectPromiseRef.current) {
        return connectPromiseRef.current;
      }

      // Pre-add the target Celo chain to the injected wallet BEFORE opening
      // the AppKit modal. wallet_addEthereumChain works without an active
      // connection and is a no-op if the chain already exists.
      const targetNetwork = getTargetNetwork();
      const injectedProvider =
        typeof window !== 'undefined' && window.ethereum?.request
          ? window.ethereum
          : null;
      if (injectedProvider) {
        try {
          const chainIdHex = `0x${Number(targetNetwork.id).toString(16)}`;
          await injectedProvider.request({
            method: 'wallet_addEthereumChain',
            params: [
              {
                chainId: chainIdHex,
                chainName: targetNetwork.name,
                nativeCurrency: targetNetwork.nativeCurrency,
                rpcUrls: targetNetwork?.rpcUrls?.default?.http || [],
                blockExplorerUrls: targetNetwork?.blockExplorers?.default?.url
                  ? [targetNetwork.blockExplorers.default.url]
                  : [],
              },
            ],
          });
        } catch {
          // User rejected or wallet doesn't support it — continue anyway
        }
      }

      connectPromiseRef.current = new Promise((resolve) => {
        const finalizeConnect = (result) => {
          if (connectTimeoutRef.current) {
            clearTimeout(connectTimeoutRef.current);
            connectTimeoutRef.current = null;
          }
          connectResolveRef.current = null;
          connectFinalizeRef.current = null;
          connectPromiseRef.current = null;
          resolve(result);
        };

        connectResolveRef.current = finalizeConnect;
        connectFinalizeRef.current = finalizeConnect;

        open({ view: 'Connect' }).catch(() => {
          if (connectResolveRef.current) {
            finalizeConnect(null);
          }
        });

        connectTimeoutRef.current = setTimeout(() => {
          if (connectResolveRef.current) {
            finalizeConnect(null);
          }
        }, 300000);
      });
      const connectedAccount = await connectPromiseRef.current;

      if (connectedAccount && user && user._id && !user.walletAddress) {
        await linkWalletWithUser(connectedAccount, user);
      }

      if (connectedAccount) {
        try {
          await ensureTargetNetwork();
        } catch (networkError) {
          console.error(
            '[connectWallet] Failed to ensure target network:',
            networkError,
          );
        }
      }

      return connectedAccount;
    } catch (e) {
      console.error(
        '[connectWallet] Exception during connectWallet process:',
        e,
      );
      return null;
    }
  }, [isConnected, address, user, open, ensureTargetNetwork]);

  const connectWallet = useCallback(async () => {
    const call = ++connectCallRef.current;
    setIsConnecting(true);
    try {
      return await connectAndLink();
    } finally {
      // An earlier call can hang on a signature the wallet never answers; the latest call decides.
      if (call === connectCallRef.current) setIsConnecting(false);
    }
  }, [connectAndLink]);

  const switchNetwork = useCallback(async () => {
    try {
      await ensureTargetNetwork();
    } catch (switchError) {
      console.error('[switchNetwork] Error switching network:', switchError);
      setError(switchError);
    }
  }, [ensureTargetNetwork]);

  return (
    <WalletStateContext.Provider
      value={{
        isWalletConnected,
        isConnecting,
        isWalletReady,
        isCorrectNetwork,
        hasSameConnectedAccount,
        account,
        balanceTotal,
        balanceAvailable,
        balanceCeurAvailable,
        balanceCeloAvailable,
        balanceNativeAvailable,
        proofOfPresence,
        bookedDates,
        error,
        library,
        chainId,
      }}
    >
      <WalletDispatchContext.Provider
        value={{
          connectWallet,
          switchNetwork,
          updateWalletBalance,
          updateCeurBalance,
          updateCeloBalance,
          refetchBookingDates: safeRefetchBookingDates,
          signMessage,
        }}
      >
        {children}
      </WalletDispatchContext.Provider>
    </WalletStateContext.Provider>
  );
};

export const WalletProviderWithReown = ({ children }) => (
  <WalletProviderInner>{children}</WalletProviderInner>
);
