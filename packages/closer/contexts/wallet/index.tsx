import {
  type ComponentType,
  type PropsWithChildren,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';

import {
  WalletDispatchContext,
  WalletStateContext,
  defaultWalletState,
} from './hooks';
import { hasStoredWalletSession } from './storedSession';
import type { WalletActionsValue, WalletStateValue } from './wallet.types';

export const WalletState = WalletStateContext;
export const WalletDispatch = WalletDispatchContext;

type Publish = (state: WalletStateValue, dispatch: WalletActionsValue) => void;

const PublishWallet = ({ onChange }: { onChange: Publish }) => {
  const state = useContext(WalletStateContext);
  const dispatch = useContext(WalletDispatchContext);
  useEffect(() => onChange(state, dispatch), [state, dispatch, onChange]);
  return null;
};

/**
 * Serves wallet context without the wallet libraries, and loads them only for a
 * stored wallet session or the first wallet action, so pages that never touch a
 * wallet do not download or run them.
 */
export const WalletProvider = ({ children }: PropsWithChildren) => {
  const [ReownProvider, setReownProvider] =
    useState<ComponentType<PropsWithChildren> | null>(null);
  const [state, setState] = useState<
    WalletStateValue | typeof defaultWalletState
  >(defaultWalletState);
  const loadingRef = useRef<Promise<void> | null>(null);
  const dispatchRef = useRef<WalletActionsValue | null>(null);

  const wallet = useMemo(() => {
    let resolveReady: (dispatch: WalletActionsValue) => void = () => {};
    const ready = new Promise<WalletActionsValue>((resolve) => {
      resolveReady = resolve;
    });

    const load = () => {
      // Literal read on purpose: the bundler only skips this chunk when it sees the env value inline.
      if (
        !loadingRef.current &&
        process.env.NEXT_PUBLIC_FEATURE_WEB3_WALLET === 'true'
      ) {
        loadingRef.current = import('./WalletProviderWithReown').then(
          (mod) => setReownProvider(() => mod.WalletProviderWithReown),
          (error) => {
            loadingRef.current = null;
            throw error;
          },
        );
      }
      return loadingRef.current;
    };

    const loaded = async (): Promise<WalletActionsValue | null> => {
      if (dispatchRef.current) return dispatchRef.current;
      const loading = load();
      if (!loading) return null;
      try {
        await loading;
      } catch (error) {
        console.error('[WalletProvider] Failed to load the wallet:', error);
        return null;
      }
      return ready;
    };

    const publish: Publish = (nextState, dispatch) => {
      dispatchRef.current = dispatch;
      resolveReady(dispatch);
      setState(nextState);
    };

    // Stable functions that forward to the loaded provider, so callers that captured them earlier still reach it.
    const dispatch: WalletActionsValue = {
      connectWallet: async () => (await loaded())?.connectWallet() ?? null,
      switchNetwork: async () => {
        await (await loaded())?.switchNetwork();
      },
      signMessage: async (msg, accountId) =>
        (await loaded())?.signMessage(msg, accountId) ?? null,
      updateWalletBalance: () => dispatchRef.current?.updateWalletBalance(),
    };

    return { load, publish, dispatch };
  }, []);

  useEffect(() => {
    if (hasStoredWalletSession()) {
      wallet.load()?.catch((error) => {
        console.error('[WalletProvider] Failed to load the wallet:', error);
      });
    }
  }, [wallet]);

  // Memoised so re-rendering this provider on a state update does not re-render the wallet subtree.
  const walletTree = useMemo(
    () =>
      ReownProvider && (
        <ReownProvider>
          <PublishWallet onChange={wallet.publish} />
        </ReownProvider>
      ),
    [ReownProvider, wallet],
  );

  return (
    <WalletStateContext.Provider value={state}>
      <WalletDispatchContext.Provider value={wallet.dispatch}>
        {walletTree}
        {children}
      </WalletDispatchContext.Provider>
    </WalletStateContext.Provider>
  );
};
