import { useContext, useEffect } from 'react';

import { act, render, waitFor } from '@testing-library/react';

import { WalletProvider } from '.';
import { WalletDispatchContext, WalletStateContext } from './hooks';

const ADDRESS = '0x1111111111111111111111111111111111111111';

const mockReown = {
  rendered: 0,
  loads: 0,
  failLoads: 0,
  connectWallet: jest.fn(async () => ADDRESS),
  signMessage: jest.fn(async () => '0xsigned'),
  requestSignature: jest.fn(async () => ({ signature: '0xsigned' })),
  switchNetwork: jest.fn(async () => {}),
  updateWalletBalance: jest.fn(),
};

jest.mock('./WalletProviderWithReown', () => {
  const { WalletDispatchContext: Dispatch, WalletStateContext: State } =
    jest.requireActual('./hooks');
  const Provider = ({ children }: { children: React.ReactNode }) => {
    mockReown.rendered += 1;
    return (
      <State.Provider
        value={{
          isWalletConnected: true,
          isConnecting: false,
          account: ADDRESS,
        }}
      >
        <Dispatch.Provider
          value={{
            connectWallet: mockReown.connectWallet,
            signMessage: mockReown.signMessage,
            requestSignature: mockReown.requestSignature,
            switchNetwork: mockReown.switchNetwork,
            updateWalletBalance: mockReown.updateWalletBalance,
          }}
        >
          {children}
        </Dispatch.Provider>
      </State.Provider>
    );
  };
  return {
    __esModule: true,
    // A getter, so a test can make the chunk load fail like a network error would.
    get WalletProviderWithReown() {
      mockReown.loads += 1;
      if (mockReown.failLoads > 0) {
        mockReown.failLoads -= 1;
        throw new Error('chunk load failed');
      }
      return Provider;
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

// Starts calls inside act without awaiting them: they wait on the render that act holds back until it returns.
// Wrapped in an object so a returned promise is handed back unawaited.
const start = async <T,>(calls: () => T): Promise<{ value: T }> => {
  let value!: T;
  await act(async () => {
    value = calls();
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
  return { value };
};

describe('WalletProvider', () => {
  const flag = process.env.NEXT_PUBLIC_FEATURE_WEB3_WALLET;

  beforeEach(() => {
    jest.clearAllMocks();
    mockReown.rendered = 0;
    mockReown.loads = 0;
    mockReown.failLoads = 0;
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

    const { value: connected } = await start(() => connectWallet());

    await expect(connected).resolves.toBe(ADDRESS);
    expect(mockReown.connectWallet).toHaveBeenCalledTimes(1);
    await expect(signMessage('hello', ADDRESS)).resolves.toBe('0xsigned');
    expect(mockReown.signMessage).toHaveBeenCalledWith('hello', ADDRESS);
    expect(state.isWalletConnected).toBe(true);
    expect(mounts).toBe(1);
  });

  it('reports isConnecting while the wallet code downloads', async () => {
    renderProvider();
    await settle();

    let connected: Promise<string | null> = Promise.resolve(null);
    act(() => {
      connected = dispatch.connectWallet();
    });
    expect(state.isConnecting).toBe(true);

    await start(() => null);
    await expect(connected).resolves.toBe(ADDRESS);
    expect(state.isConnecting).toBe(false);
  });

  it('returns null when the download fails, clears isConnecting, and retries on the next action', async () => {
    const consoleError = jest
      .spyOn(console, 'error')
      .mockImplementation(() => {});
    mockReown.failLoads = 1;
    renderProvider();
    await settle();
    const { connectWallet } = dispatch;

    let failed: Promise<string | null> = Promise.resolve(null);
    act(() => {
      failed = connectWallet();
    });
    expect(state.isConnecting).toBe(true);
    await act(async () => {
      await expect(failed).resolves.toBeNull();
    });
    expect(state.isConnecting).toBe(false);
    expect(mockReown.connectWallet).not.toHaveBeenCalled();

    const { value: retried } = await start(() => connectWallet());
    await expect(retried).resolves.toBe(ADDRESS);
    expect(mockReown.loads).toBe(2);
    expect(mockReown.connectWallet).toHaveBeenCalledTimes(1);
    consoleError.mockRestore();
  });

  it('loads once for two actions fired before the download resolves, and runs each once', async () => {
    renderProvider();
    await settle();

    const {
      value: [connected, signed],
    } = await start(() => [
      dispatch.connectWallet(),
      dispatch.signMessage('hello', ADDRESS),
    ]);

    await expect(connected).resolves.toBe(ADDRESS);
    await expect(signed).resolves.toBe('0xsigned');
    expect(mockReown.loads).toBe(1);
    expect(mockReown.connectWallet).toHaveBeenCalledTimes(1);
    expect(mockReown.signMessage).toHaveBeenCalledTimes(1);
  });

  it('forwards requestSignature, and says when the wallet code did not load', async () => {
    const consoleError = jest
      .spyOn(console, 'error')
      .mockImplementation(() => {});
    mockReown.failLoads = 1;
    renderProvider();
    await settle();
    const { requestSignature } = dispatch;

    const { value: failed } = await start(() =>
      requestSignature('hello', ADDRESS),
    );
    await expect(failed).resolves.toEqual({
      signature: null,
      failure: 'not_loaded',
    });

    const { value: signed } = await start(() =>
      requestSignature('hello', ADDRESS),
    );
    await expect(signed).resolves.toEqual({ signature: '0xsigned' });
    expect(mockReown.requestSignature).toHaveBeenCalledWith('hello', ADDRESS);
    consoleError.mockRestore();
  });

  it('forwards switchNetwork once loaded, and treats updateWalletBalance before then as a no-op', async () => {
    renderProvider();
    await settle();
    const { switchNetwork, updateWalletBalance } = dispatch;

    expect(() => updateWalletBalance()).not.toThrow();
    expect(mockReown.rendered).toBe(0);

    const { value: switched } = await start(() => switchNetwork());
    await expect(switched).resolves.toBeUndefined();
    expect(mockReown.switchNetwork).toHaveBeenCalledTimes(1);
    expect(mockReown.updateWalletBalance).not.toHaveBeenCalled();

    updateWalletBalance();
    expect(mockReown.updateWalletBalance).toHaveBeenCalledTimes(1);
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
