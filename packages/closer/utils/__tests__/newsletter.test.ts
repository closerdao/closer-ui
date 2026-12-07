import { TRPCClientError } from '@trpc/client';

import { applyInteractionIsHumanFromResponse } from '../interactionSession';
import { subscribe } from '../newsletter';
import { trpc } from '../trpc';

jest.mock('../interactionSession', () => ({
  applyInteractionIsHumanFromResponse: jest.fn(),
}));

jest.mock('../trpc', () => ({
  ...jest.requireActual('../trpc'),
  trpc: { newsletter: { subscribe: { mutate: jest.fn() } } },
}));

const mockedSubscribe = trpc.newsletter.subscribe
  .mutate as unknown as jest.Mock;
const mockedApplyIsHuman = applyInteractionIsHumanFromResponse as jest.Mock;

const form = {
  email: 'ada@example.com',
  screenname: '',
  tags: ['signup-modal'],
  turnstileToken: 'tt',
};

beforeEach(() => {
  jest.clearAllMocks();
});

describe('subscribe', () => {
  it('calls newsletter.subscribe with the form and applies isHuman', async () => {
    const result = { status: 'Subscription successful', isHuman: true };
    mockedSubscribe.mockResolvedValue(result);

    await expect(subscribe(form)).resolves.toBe(result);
    expect(mockedSubscribe).toHaveBeenCalledWith(form);
    expect(mockedApplyIsHuman).toHaveBeenCalledWith(result);
  });

  it('rejects a failed human check in legacy error shape', async () => {
    const message = 'Turnstile verification failed.';
    mockedSubscribe.mockRejectedValue(
      new TRPCClientError(message, {
        result: {
          error: {
            message,
            code: -32600,
            data: { code: 'BAD_REQUEST', httpStatus: 400, zodError: null },
          },
        },
      }),
    );

    await expect(subscribe(form)).rejects.toMatchObject({
      response: { status: 400, data: { error: message } },
    });
    expect(mockedApplyIsHuman).not.toHaveBeenCalled();
  });
});
