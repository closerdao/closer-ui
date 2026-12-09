import { getWalletConnectionState } from './connectionState';

const PROFILE = '0xAbC0000000000000000000000000000000000001';
const OTHER = '0xdef0000000000000000000000000000000000002';

const ready = {
  isConnecting: false,
  isWalletConnected: true,
  isCorrectNetwork: true,
  account: PROFILE.toLowerCase(),
  profileWallet: PROFILE,
};

describe('getWalletConnectionState', () => {
  it('is ready on the right network with the profile wallet, whatever the case', () => {
    expect(getWalletConnectionState(ready)).toBe('ready');
  });

  it('is not connected without a wallet', () => {
    expect(
      getWalletConnectionState({
        ...ready,
        isWalletConnected: false,
        account: null,
      }),
    ).toBe('not_connected');
  });

  it('asks to connect while the profile has no wallet yet', () => {
    expect(getWalletConnectionState({ ...ready, profileWallet: null })).toBe(
      'not_connected',
    );
  });

  it('is connecting while a connection or link is under way', () => {
    expect(
      getWalletConnectionState({
        ...ready,
        isConnecting: true,
        isWalletConnected: false,
      }),
    ).toBe('connecting');
    expect(getWalletConnectionState({ ...ready, isConnecting: true })).toBe(
      'connecting',
    );
  });

  it('is on the wrong network before the account is compared', () => {
    expect(
      getWalletConnectionState({
        ...ready,
        isCorrectNetwork: false,
        account: OTHER,
      }),
    ).toBe('wrong_network');
  });

  it('flags a wallet that is not the one on the profile', () => {
    expect(getWalletConnectionState({ ...ready, account: OTHER })).toBe(
      'wrong_account',
    );
  });
});
