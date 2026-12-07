import { renderHook, waitFor } from '@testing-library/react';

import { PaymentConfig } from '../../types/api';
import { getCachedConfig } from '../../utils/cachedConfig.helpers';
import {
  overlayLivePaymentConfig,
  parseLivePaymentConfigValue,
  useLivePaymentConfig,
} from '../useLivePaymentConfig';

jest.mock('../../utils/trpc', () => ({
  ...jest.requireActual('../../utils/trpc'),
  trpc: { config: { get: { query: jest.fn() } } },
}));

jest.mock('../../utils/cachedConfig.helpers', () => ({
  getCachedConfig: jest.fn(),
}));

const mockedGetCachedConfig = getCachedConfig as jest.MockedFunction<
  typeof getCachedConfig
>;

const mockedConfigGet = jest.requireMock('../../utils/trpc').trpc.config.get
  .query as jest.Mock;

const snapshotPayment: PaymentConfig = {
  cardPayment: false,
  connectedAccountId: '',
  connectStatus: 'pending',
  vatRate: 23,
} as PaymentConfig;

const livePayment: PaymentConfig = {
  cardPayment: true,
  connectedAccountId: 'acct_live',
  connectStatus: 'active',
} as PaymentConfig;

describe('parseLivePaymentConfigValue', () => {
  test('reads a CRUD payment row', () => {
    expect(
      parseLivePaymentConfigValue({
        results: { value: livePayment },
      }),
    ).toEqual(livePayment);
  });

  test('ignores arrays, empty mocks, and missing value', () => {
    expect(parseLivePaymentConfigValue({ results: [] })).toBeNull();
    expect(parseLivePaymentConfigValue({ results: {} })).toBeNull();
    expect(parseLivePaymentConfigValue({})).toBeNull();
    expect(parseLivePaymentConfigValue(null)).toBeNull();
  });
});

describe('overlayLivePaymentConfig', () => {
  test('live Connect fields win over the snapshot', () => {
    expect(overlayLivePaymentConfig(snapshotPayment, livePayment)).toEqual({
      ...snapshotPayment,
      ...livePayment,
    });
  });

  test('keeps the snapshot object when Connect gating is unchanged', () => {
    const liveSameGating = {
      ...livePayment,
      connectedAccountId: '',
      cardPayment: false,
      connectStatus: 'pending',
      vatRate: 10,
    } as PaymentConfig;
    expect(overlayLivePaymentConfig(snapshotPayment, liveSameGating)).toBe(
      snapshotPayment,
    );
  });

  test('keeps the snapshot when there is no live row', () => {
    expect(overlayLivePaymentConfig(snapshotPayment, null)).toBe(
      snapshotPayment,
    );
  });
});

describe('useLivePaymentConfig', () => {
  beforeEach(() => {
    mockedGetCachedConfig.mockReset();
    mockedConfigGet.mockReset();
    mockedGetCachedConfig.mockReturnValue(snapshotPayment);
  });

  test('overlays live Connect fields on the snapshot', async () => {
    mockedConfigGet.mockResolvedValue({ value: livePayment });

    const { result } = renderHook(() => useLivePaymentConfig());
    expect(result.current).toEqual(snapshotPayment);

    await waitFor(() => {
      expect(result.current?.connectedAccountId).toBe('acct_live');
    });
    expect(result.current).toEqual({
      ...snapshotPayment,
      ...livePayment,
    });
    expect(mockedConfigGet).toHaveBeenCalledWith({ idOrSlug: 'payment' });
  });

  test('keeps the snapshot when the request fails', async () => {
    mockedConfigGet.mockRejectedValue(new Error('network'));

    const { result } = renderHook(() => useLivePaymentConfig());
    expect(result.current).toEqual(snapshotPayment);

    await waitFor(() => {
      expect(mockedConfigGet).toHaveBeenCalled();
    });
    expect(result.current).toEqual(snapshotPayment);
  });

  test('ignores a junk payload and keeps the snapshot', async () => {
    mockedConfigGet.mockResolvedValue([]);

    const { result } = renderHook(() => useLivePaymentConfig());

    await waitFor(() => {
      expect(mockedConfigGet).toHaveBeenCalled();
    });
    expect(result.current).toEqual(snapshotPayment);
  });
});
