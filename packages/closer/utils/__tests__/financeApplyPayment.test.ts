import {
  getNextFinancePaymentRemainingDue,
  isAllowedFinancePaymentProofFile,
  uploadFinancePaymentProof,
} from '../financeApplyPayment';

const mockDoRefresh = jest.fn<Promise<unknown>, []>();
jest.mock('../authRefresh', () => ({
  __esModule: true,
  doRefresh: () => mockDoRefresh(),
  notifySessionInvalid: jest.fn(),
}));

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

describe('getNextFinancePaymentRemainingDue', () => {
  it('returns remaining due on the first unpaid month', () => {
    const remaining = getNextFinancePaymentRemainingDue(
      {
        paymentsScheduled: {
          '2026-01': {
            status: 'paid',
            amountDue: 250,
            amountPaid: 250,
            paymentDate: '',
          },
          '2026-02': {
            status: 'pending',
            amountDue: 250,
            amountPaid: 100,
            paymentDate: '',
          },
        },
      } as any,
      250,
    );
    expect(remaining).toBe(150);
  });

  it('falls back to the monthly installment when amountDue is missing', () => {
    const remaining = getNextFinancePaymentRemainingDue(
      {
        paymentsScheduled: {
          '2026-01': { status: 'pending', amountPaid: 0, paymentDate: '' },
        },
      } as any,
      433.33,
    );
    expect(remaining).toBe(433.33);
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
