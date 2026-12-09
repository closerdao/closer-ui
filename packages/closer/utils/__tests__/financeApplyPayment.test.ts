import {
  financeChargeMethodLabelKey,
  isAllowedFinancePaymentProofFile,
  uploadFinancePaymentProof,
} from '../financeApplyPayment';

const mockDoRefresh = jest.fn<Promise<unknown>, []>();
jest.mock('../authRefresh', () => ({
  __esModule: true,
  doRefresh: () => mockDoRefresh(),
  notifySessionInvalid: jest.fn(),
}));

describe('financeChargeMethodLabelKey', () => {
  it('labels the method an admin picked for a recorded payment', () => {
    expect(
      financeChargeMethodLabelKey({
        method: 'manual',
        meta: { paymentMethod: 'bank-transfer' },
      }),
    ).toBe('token_sales_dashboard_financed_apply_payment_method_bank_transfer');
  });

  it('labels a recorded payment whose picked method is not sent', () => {
    expect(financeChargeMethodLabelKey({ method: 'manual', meta: {} })).toBe(
      'token_sales_dashboard_financed_charge_method_manual',
    );
    expect(
      financeChargeMethodLabelKey({
        method: 'manual',
        meta: { paymentMethod: 'barter' },
      }),
    ).toBe('token_sales_dashboard_financed_charge_method_manual');
  });

  it('leaves other methods to show as sent', () => {
    expect(financeChargeMethodLabelKey({ method: 'monerium' })).toBeNull();
  });
});

describe('isAllowedFinancePaymentProofFile', () => {
  it('accepts images and PDFs', () => {
    expect(
      isAllowedFinancePaymentProofFile(
        new File(['x'], 'a.png', { type: 'image/png' }),
      ),
    ).toBe(true);
    expect(
      isAllowedFinancePaymentProofFile(
        new File(['x'], 'a.pdf', { type: 'application/pdf' }),
      ),
    ).toBe(true);
  });

  it('rejects other types', () => {
    expect(
      isAllowedFinancePaymentProofFile(
        new File(['x'], 'a.txt', { type: 'text/plain' }),
      ),
    ).toBe(false);
  });
});

describe('uploadFinancePaymentProof', () => {
  const file = new File(['x'], 'proof.pdf', { type: 'application/pdf' });
  const realFetch = global.fetch;

  beforeEach(() => {
    mockDoRefresh.mockReset();
  });
  afterEach(() => {
    delete process.env.NEXT_PUBLIC_TRPC_URL;
    global.fetch = realFetch;
  });

  it('posts to /upload/file on the tRPC origin and returns the url', async () => {
    process.env.NEXT_PUBLIC_TRPC_URL = 'http://api.test/trpc';
    const fetchMock = jest.fn().mockResolvedValueOnce({
      status: 201,
      ok: 201 < 400,
      json: async () => ({ results: { url: 'https://f/p' } }),
    });
    global.fetch = fetchMock;

    await expect(uploadFinancePaymentProof(file)).resolves.toBe('https://f/p');
    expect(fetchMock.mock.calls[0][0]).toBe('http://api.test/upload/file');
  });

  it('refreshes once on 401 and retries /upload/file on the tRPC origin', async () => {
    process.env.NEXT_PUBLIC_TRPC_URL = 'http://api.test/trpc';
    mockDoRefresh.mockResolvedValueOnce({});
    const fetchMock = jest
      .fn()
      .mockResolvedValueOnce({
        status: 401,
        ok: false,
        json: async () => ({ error: 'Please sign in to do this.' }),
      })
      .mockResolvedValueOnce({
        status: 201,
        ok: true,
        json: async () => ({ results: { url: 'https://f/p' } }),
      });
    global.fetch = fetchMock;

    await expect(uploadFinancePaymentProof(file)).resolves.toBe('https://f/p');
    expect(mockDoRefresh).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('throws when the response has no url', async () => {
    process.env.NEXT_PUBLIC_TRPC_URL = 'http://api.test/trpc';
    global.fetch = jest.fn().mockResolvedValueOnce({
      status: 201,
      ok: true,
      json: async () => ({ results: {} }),
    });

    await expect(uploadFinancePaymentProof(file)).rejects.toThrow(
      'Upload did not return a file URL',
    );
  });
});
