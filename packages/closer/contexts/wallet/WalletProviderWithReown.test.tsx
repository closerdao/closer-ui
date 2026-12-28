import { useContext } from 'react';

import { act, render, waitFor } from '@testing-library/react';

import { logMetric } from '../../utils/metrics';
import { linkWallet } from '../../utils/user';
import { WalletProviderWithReown } from './WalletProviderWithReown';
import { WalletDispatchContext, WalletStateContext } from './hooks';

const ADDRESS = '0x1111111111111111111111111111111111111111';

let appKit: { walletProvider: any; address?: string; isConnected: boolean };
const open = jest.fn(async () => undefined);

jest.mock('@reown/appkit/react', () => ({
  useAppKit: () => ({ open }),
  useAppKitAccount: () => ({
    address: appKit.address,
    isConnected: appKit.isConnected,
  }),
  useAppKitNetwork: () => ({ chainId: 42220, switchNetwork: jest.fn() }),
  useAppKitProvider: () => ({ walletProvider: appKit.walletProvider }),
  useAppKitState: () => ({ open: false }),
}));

jest.mock('swr', () => ({
  __esModule: true,
  default: (_key: unknown, options?: { fallbackData?: unknown }) => ({
    data: options?.fallbackData,
    mutate: jest.fn(),
  }),
}));

const user = { _id: 'u1', walletAddress: undefined };
jest.mock('../auth', () => ({
  useAuth: () => ({ user, refetchUser: jest.fn(async () => undefined) }),
}));

jest.mock('../../utils/auth', () => ({
  walletNonce: jest.fn(async () => ({ nonce: 'n1' })),
}));

jest.mock('../../utils/metrics', () => ({ logMetric: jest.fn() }));

jest.mock('../../utils/user', () => ({
  linkWallet: jest.fn(async () => ({})),
}));

const connectedProvider = () => ({
  request: jest.fn(async ({ method }: { method: string }) =>
    method === 'personal_sign' ? '0xsigned' : null,
  ),
});

let dispatch: any;
let state: any;
const Capture = () => {
  dispatch = useContext(WalletDispatchContext);
  state = useContext(WalletStateContext);
  return null;
};

const tree = (
  <WalletProviderWithReown>
    <Capture />
  </WalletProviderWithReown>
);

const renderProvider = () =>
  render(
    <WalletProviderWithReown>
      <Capture />
    </WalletProviderWithReown>,
  );

describe('WalletProviderWithReown', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    appKit = { walletProvider: undefined, isConnected: false };
  });

  it('signs with the provider connected after the caller took signMessage', async () => {
    const { rerender } = renderProvider();
    const { signMessage } = dispatch;

    const provider = connectedProvider();
    appKit = { walletProvider: provider, address: ADDRESS, isConnected: true };
    rerender(
      <WalletProviderWithReown>
        <Capture />
      </WalletProviderWithReown>,
    );

    await expect(signMessage('hello', ADDRESS)).resolves.toBe('0xsigned');
    expect(provider.request).toHaveBeenCalledWith({
      method: 'personal_sign',
      params: ['hello', ADDRESS],
    });
  });

  it('links the wallet with the provider the modal connected', async () => {
    const { rerender } = renderProvider();
    const { connectWallet } = dispatch;

    const connected: Promise<string | null> = connectWallet();
    await waitFor(() => expect(open).toHaveBeenCalled());

    const provider = connectedProvider();
    appKit = { walletProvider: provider, address: ADDRESS, isConnected: true };
    await act(async () => {
      rerender(
        <WalletProviderWithReown>
          <Capture />
        </WalletProviderWithReown>,
      );
    });

    await expect(connected).resolves.toBe(ADDRESS);
    expect(provider.request).toHaveBeenCalledWith({
      method: 'personal_sign',
      params: ['Signing in with code n1', ADDRESS],
    });
    expect(linkWallet).toHaveBeenCalledWith({
      signedMessage: '0xsigned',
      walletAddress: ADDRESS,
      message: 'Signing in with code n1',
    });
  });

  it('logs a connection once, when the wallet goes from disconnected to connected', () => {
    const { rerender } = renderProvider();
    expect(logMetric).not.toHaveBeenCalled();

    appKit = {
      walletProvider: connectedProvider(),
      address: ADDRESS,
      isConnected: true,
    };
    rerender(tree);
    rerender(tree);

    expect(logMetric).toHaveBeenCalledTimes(1);
    expect(logMetric).toHaveBeenCalledWith({
      event: 'wallet-connect-success',
      category: 'wallet',
      value: 'connect-success',
    });
  });

  it('asks for the signature again when the first request was never answered', async () => {
    const sign = jest
      .fn()
      .mockReturnValueOnce(new Promise(() => undefined))
      .mockResolvedValueOnce('0xsigned');
    const provider = {
      request: jest.fn(({ method }: { method: string }) =>
        method === 'personal_sign' ? sign() : Promise.resolve(null),
      ),
    };
    appKit = { walletProvider: provider, address: ADDRESS, isConnected: true };
    renderProvider();

    act(() => {
      void dispatch.connectWallet();
    });
    await waitFor(() => expect(sign).toHaveBeenCalledTimes(1));
    expect(state.isConnecting).toBe(true);

    let second: Promise<string | null> = Promise.resolve(null);
    act(() => {
      second = dispatch.connectWallet();
    });
    await act(async () => {
      await expect(second).resolves.toBe(ADDRESS);
    });

    expect(sign).toHaveBeenCalledTimes(2);
    expect(linkWallet).toHaveBeenCalledTimes(1);
    expect(state.isConnecting).toBe(false);
  });

  describe('signing over WalletConnect', () => {
    // Refuses like the installed client: a chain or method missing from the session never leaves the page.
    const walletConnectProvider = (
      approved: string[],
      defaultChain: number,
    ) => {
      const sent: string[] = [];
      const request = jest.fn(
        async ({ method }: { method: string }, chain?: string) => {
          if (method === 'eth_chainId') return defaultChain;
          const target = chain ?? `eip155:${defaultChain}`;
          if (!approved.includes(target)) {
            throw new Error(`Missing or invalid. request() chainId: ${target}`);
          }
          sent.push(target);
          return '0xsigned';
        },
      );
      const accounts = approved.map((chain) => `${chain}:${ADDRESS}`);
      return {
        sent,
        request,
        session: { namespaces: { eip155: { accounts } } },
      };
    };

    const signWith = async (provider: unknown, address = ADDRESS) => {
      appKit = { walletProvider: provider, address, isConnected: true };
      renderProvider();
      return dispatch.signMessage('hello', address);
    };

    it('signs on an approved chain when the session never approved the current one', async () => {
      const provider = walletConnectProvider(['eip155:1'], 42220);

      await expect(signWith(provider)).resolves.toBe('0xsigned');
      expect(provider.sent).toEqual(['eip155:1']);
    });

    it('stays on the current chain when the session approved it', async () => {
      const provider = walletConnectProvider(
        ['eip155:1', 'eip155:42220'],
        42220,
      );

      await expect(signWith(provider)).resolves.toBe('0xsigned');
      expect(provider.sent).toEqual(['eip155:42220']);
    });

    it('finds the approved chain whatever the case of the address', async () => {
      const mixed = '0xABCDEFabcdef1111111111111111111111111111';
      const provider = walletConnectProvider(['eip155:1'], 42220);
      provider.session.namespaces.eip155.accounts = [
        `eip155:1:${mixed.toLowerCase()}`,
      ];

      await expect(signWith(provider, mixed)).resolves.toBe('0xsigned');
      expect(provider.sent).toEqual(['eip155:1']);
    });
  });

  describe('requestSignature', () => {
    it('answers the signature', async () => {
      appKit = {
        walletProvider: connectedProvider(),
        address: ADDRESS,
        isConnected: true,
      };
      renderProvider();

      await expect(
        dispatch.requestSignature('hello', ADDRESS),
      ).resolves.toEqual({ signature: '0xsigned' });
    });

    it('says when there is no provider', async () => {
      renderProvider();

      await expect(
        dispatch.requestSignature('hello', ADDRESS),
      ).resolves.toEqual({ signature: null, failure: 'no_provider' });
      await expect(dispatch.signMessage('hello', ADDRESS)).resolves.toBeNull();
    });

    it.each([
      ['declined', { code: 4001, message: 'x' }],
      ['declined', { code: 5000, message: 'x' }],
      ['declined', new Error('User rejected the request.')],
      ['session_gone', { code: 6000, message: 'User disconnected.' }],
      ['session_gone', new Error('Expired. session topic: abc')],
      [
        'session_gone',
        new Error("No matching key. session topic doesn't exist: abc"),
      ],
      [
        'session_gone',
        new Error(
          'Missing or invalid. Record was recently deleted - session: abc',
        ),
      ],
      ['session_gone', new Error('Please call connect() before request()')],
      [
        'not_approved',
        new Error('Missing or invalid. request() chainId: eip155:42220'),
      ],
      [
        'not_approved',
        new Error('Missing or invalid. request() method: personal_sign'),
      ],
      ['not_approved', { code: 4100, message: 'x' }],
      ['other', new Error('Request expired. Please try again.')],
      ['other', null],
    ])('says %s for %p', async (failure, thrown) => {
      const request = jest.fn(async () => {
        throw thrown;
      });
      appKit = {
        walletProvider: { request },
        address: ADDRESS,
        isConnected: true,
      };
      renderProvider();

      await expect(
        dispatch.requestSignature('hello', ADDRESS),
      ).resolves.toEqual({ signature: null, failure });
      await expect(dispatch.signMessage('hello', ADDRESS)).resolves.toBeNull();
    });
  });
});
