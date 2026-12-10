import { useContext, useEffect } from 'react';

import { act, render, waitFor } from '@testing-library/react';

import { WalletProvider } from '.';
import { WalletDispatchContext, WalletStateContext } from './hooks';

const ADDRESS = '0x1111111111111111111111111111111111111111';

const mockReown = {
  rendered: 0,
  connectWallet: jest.fn(async () => ADDRESS),
  signMessage: jest.fn(async () => '0xsigned'),
};

jest.mock('./WalletProviderWithReown', () => {
  const { WalletDispatchContext: Dispatch, WalletStateContext: State } =
    jest.requireActual('./hooks');
  return {
    WalletProviderWithReown: ({ children }: { children: React.ReactNode }) => {
      mockReown.rendered += 1;
      return (
        <State.Provider value={{ isWalletConnected: true, account: ADDRESS }}>
          <Dispatch.Provider
            value={{
              connectWallet: mockReown.connectWallet,
              signMessage: mockReown.signMessage,
              switchNetwork: jest.fn(),
              updateWalletBalance: jest.fn(),
            }}
          >
            {children}
          </Dispatch.Provider>
        </State.Provider>
      );
    },
  };
});

let dispatch: any;
let state: any;
let mounts = 0;
const Capture = () => {
  dispatch = useContext(WalletDispatchContext);
  state = useContext(WalletStateContext);
  useEffect(() => {
    mounts += 1;
  }, []);
  return null;
};

const renderProvider = () =>
  render(
    <WalletProvider>
      <Capture />
    </WalletProvider>,
  );

const settle = () => act(async () => {});

describe('WalletProvider', () => {
  const flag = process.env.NEXT_PUBLIC_FEATURE_WEB3_WALLET;

  beforeEach(() => {
    jest.clearAllMocks();
    mockReown.rendered = 0;
    mounts = 0;
    localStorage.clear();
    process.env.NEXT_PUBLIC_FEATURE_WEB3_WALLET = 'true';
  });

  afterAll(() => {
    process.env.NEXT_PUBLIC_FEATURE_WEB3_WALLET = flag;
  });

  it('does not load the wallet libraries for a visitor without a wallet session', async () => {
    renderProvider();
    await settle();

    expect(mockReown.rendered).toBe(0);
    expect(state.isWalletConnected).toBe(false);
  });

  it('loads them on mount when a wallet session is stored, so it reconnects', async () => {
    localStorage.setItem('@appkit/eip155:connected_connector_id', 'injected');
    renderProvider();

    await waitFor(() => expect(state.isWalletConnected).toBe(true));
    expect(state.account).toBe(ADDRESS);
    expect(mounts).toBe(1);
  });

  it('loads them on connect and forwards calls made through functions taken earlier', async () => {
    renderProvider();
    await settle();
    const { connectWallet, signMessage } = dispatch;

    // Not awaited inside act: the call waits on the render that act holds back until it returns.
    let connected: Promise<string | null> = Promise.resolve(null);
    await act(async () => {
      connected = connectWallet();
      await new Promise((resolve) => setTimeout(resolve, 0));
    });

    await expect(connected).resolves.toBe(ADDRESS);
    expect(mockReown.connectWallet).toHaveBeenCalledTimes(1);
    await expect(signMessage('hello', ADDRESS)).resolves.toBe('0xsigned');
    expect(mockReown.signMessage).toHaveBeenCalledWith('hello', ADDRESS);
    expect(state.isWalletConnected).toBe(true);
    expect(mounts).toBe(1);
  });

  it('never loads them when the wallet feature is off', async () => {
    process.env.NEXT_PUBLIC_FEATURE_WEB3_WALLET = 'false';
    localStorage.setItem('@appkit/connection_status', 'connected');
    renderProvider();
    await settle();

    await expect(dispatch.connectWallet()).resolves.toBeNull();
    expect(mockReown.rendered).toBe(0);
  });
});
