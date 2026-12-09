import { PropsWithChildren } from 'react';

import { act, renderHook } from '@testing-library/react';
import { BigNumber, utils } from 'ethers';

import { ConfigProvider } from '../../contexts/config';
import { WalletState } from '../../contexts/wallet';
import { useBuyTokens } from '../useBuyTokens';

const iface = new utils.Interface([
  'function buy(uint256 amount)',
  'function approve(address spender, uint256 amount) returns (bool)',
]);
const sendTransaction = jest.fn();
const calculateTotalCost = jest.fn();
const contractMock = {
  address: '0x0000000000000000000000000000000000000002',
  interface: iface,
  signer: { sendTransaction },
  calculateTotalCost,
};

jest.mock('ethers', () => {
  const actual = jest.requireActual('ethers');
  return { ...actual, Contract: jest.fn(() => contractMock) };
});

const wrapper = ({ children }: PropsWithChildren) => (
  <ConfigProvider
    config={{
      BLOCKCHAIN_DYNAMIC_SALE_CONTRACT_ADDRESS: contractMock.address,
      BLOCKCHAIN_DYNAMIC_SALE_CONTRACT_ABI: [],
      BLOCKCHAIN_DAO_TOKEN: { address: '0x01', decimals: 18 },
      BLOCKCHAIN_DAO_TOKEN_ABI: [],
      CEUR_TOKEN_ADDRESS: '0x03',
    }}
  >
    <WalletState.Provider
      value={{
        account: '0x0000000000000000000000000000000000000001',
        library: { getUncheckedSigner: jest.fn() },
      }}
    >
      {children}
    </WalletState.Provider>
  </ConfigProvider>
);

const sentArg = (fn: 'buy' | 'approve') => {
  const { data } = sendTransaction.mock.calls[0][0];
  const args = iface.decodeFunctionData(fn, data);
  return (fn === 'buy' ? args[0] : args[1]).toString();
};

beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(console, 'log').mockImplementation(() => {});
  sendTransaction.mockResolvedValue({
    hash: '0xabc',
    wait: async () => ({ status: 1, transactionHash: '0xabc' }),
  });
});

describe('useBuyTokens exact amounts', () => {
  it.each([
    // 3 cEUR: a float 5% buffer would give 3.1500000000000004
    ['3000000000000000000', '3150000000000000000'],
    // price with 6 decimals times quantity: 230.123456 × 7
    ['1610864192000000000000', '1691407401600000000000'],
    // large cost beyond float precision
    ['1234567891234567891234567', '1296296285796296285796296'],
    // wei tail rounds up so the allowance never falls short of 105%
    ['300000000000000000040', '315000000000000000042'],
    // tiny cost whose float form is exponent notation
    ['100000000000', '105000000000'],
  ])(
    'approves 105%% of a %s wei quote as exactly %s wei',
    async (costWei, approvedWei) => {
      calculateTotalCost.mockResolvedValue({
        totalCost: BigNumber.from(costWei),
      });
      const { result } = renderHook(() => useBuyTokens(), { wrapper });

      let quoted: string | null = null;
      await act(async () => {
        quoted = await result.current.getTotalCostWei('7');
        await result.current.approveCeur(quoted!);
      });

      expect(quoted).toBe(costWei);
      expect(calculateTotalCost.mock.calls[0][0].toString()).toBe(
        '7000000000000000000',
      );
      expect(sentArg('approve')).toBe(approvedWei);
    },
  );

  it('buys the exact token quantity in wei', async () => {
    const { result } = renderHook(() => useBuyTokens(), { wrapper });

    await act(async () => {
      await result.current.buyTokens('123456789');
    });

    expect(sentArg('buy')).toBe('123456789000000000000000000');
  });
});
