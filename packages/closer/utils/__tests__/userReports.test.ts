import { TRPCClientError } from '@trpc/client';

import { parseMessageFromError } from '../common';
import { trpc } from '../trpc';
import {
  createUserReport,
  fetchIsReported,
  withdrawReport,
} from '../userReports';

jest.mock('../trpc', () => ({
  ...jest.requireActual('../trpc'),
  trpc: {
    userReport: {
      mine: { query: jest.fn() },
      create: { mutate: jest.fn() },
      withdraw: { mutate: jest.fn() },
    },
  },
}));

const userReport = trpc.userReport as unknown as {
  mine: { query: jest.Mock };
  create: { mutate: jest.Mock };
  withdraw: { mutate: jest.Mock };
};

const trpcError = (code: string, httpStatus: number, message: string) =>
  new TRPCClientError(message, {
    result: {
      error: {
        message,
        code: -32600,
        data: { code, httpStatus, zodError: null },
      },
    },
  });

const report = { reason: 'spam', unsafe: true };

beforeEach(() => {
  jest.clearAllMocks();
});

describe('on tRPC', () => {
  it('reads the flag from userReport.mine; no such user is not reported', async () => {
    userReport.mine.query.mockResolvedValueOnce({ reported: true });
    userReport.mine.query.mockResolvedValueOnce(null);

    await expect(fetchIsReported('u1')).resolves.toBe(true);
    await expect(fetchIsReported('u2')).resolves.toBe(false);

    expect(userReport.mine.query.mock.calls).toEqual([
      [{ userId: 'u1' }],
      [{ userId: 'u2' }],
    ]);
  });

  it('reports and withdraws through the procedures', async () => {
    userReport.create.mutate.mockResolvedValue({ success: true });
    userReport.withdraw.mutate.mockResolvedValue({ reported: false });

    await createUserReport('u1', report);
    await withdrawReport('u1');

    expect(userReport.create.mutate.mock.calls).toEqual([
      [{ userId: 'u1', reason: 'spam', unsafe: true }],
    ]);
    expect(userReport.withdraw.mutate.mock.calls).toEqual([[{ userId: 'u1' }]]);
  });

  it("rejects with the API's text, as the page shows it", async () => {
    userReport.create.mutate.mockRejectedValue(
      trpcError('BAD_REQUEST', 400, 'You have already reported this user'),
    );
    const error = await createUserReport('u1', report).catch((e: unknown) => e);
    expect(parseMessageFromError(error)).toBe(
      'You have already reported this user',
    );

    userReport.mine.query.mockRejectedValue(
      trpcError('UNAUTHORIZED', 401, 'Unauthorized'),
    );
    await expect(fetchIsReported('u1')).rejects.toBeTruthy();
  });
});
