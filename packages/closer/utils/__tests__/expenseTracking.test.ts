import { TRPCClientError } from '@trpc/client';

import { fetchCombinedEntries, requestDocumentsZip } from '../expenseTracking';
import { trpc } from '../trpc';

jest.mock('../trpc', () => ({
  ...jest.requireActual('../trpc'),
  trpc: {
    expenseTracking: {
      entries: { query: jest.fn() },
      documentsZipToken: { mutate: jest.fn() },
    },
  },
}));

const query = (
  trpc.expenseTracking as unknown as { entries: { query: jest.Mock } }
).entries.query;

const input = {
  from: '2026-01-01',
  to: '2026-01-31',
  page: 1,
  limit: 500,
  dateBy: 'document' as const,
  toconlineDocumentType: 'FC',
};

beforeEach(() => jest.clearAllMocks());

describe('fetchCombinedEntries', () => {
  it('calls the procedure', async () => {
    query.mockResolvedValue({ entries: [], total: 0 });
    await expect(fetchCombinedEntries(input)).resolves.toEqual({
      entries: [],
      total: 0,
    });
    expect(query).toHaveBeenCalledWith(input);
  });
});

describe('requestDocumentsZip', () => {
  const zipToken = (
    trpc.expenseTracking as unknown as {
      documentsZipToken: { mutate: jest.Mock };
    }
  ).documentsZipToken.mutate;
  const zipInput = {
    from: '2026-01-01',
    to: '2026-01-31',
    dateBy: 'document',
    toconlineDocumentType: 'FC',
  };
  const trpcUrl = process.env.NEXT_PUBLIC_TRPC_URL;

  afterEach(() => {
    process.env.NEXT_PUBLIC_TRPC_URL = trpcUrl;
  });

  it('asks the procedure for the token and downloads from the tRPC origin', async () => {
    process.env.NEXT_PUBLIC_TRPC_URL = 'https://trpc.test/trpc';
    zipToken.mockResolvedValue({ token: 'trpc-jwt', count: 3 });

    await expect(requestDocumentsZip(zipInput)).resolves.toEqual({
      token: 'trpc-jwt',
      action: 'https://trpc.test/expense-tracking/documents-zip',
    });

    expect(zipToken.mock.calls).toEqual([[zipInput]]);
  });

  it('rejects with the API error text the page alerts when the range has no documents', async () => {
    zipToken.mockRejectedValue(
      new TRPCClientError('No expense documents in this period', {
        result: {
          error: {
            message: 'No expense documents in this period',
            code: -32004,
            data: { code: 'NOT_FOUND', httpStatus: 404, zodError: null },
          },
        },
      }),
    );

    await expect(requestDocumentsZip(zipInput)).rejects.toMatchObject({
      response: {
        status: 404,
        data: { error: 'No expense documents in this period' },
      },
    });
  });
});
