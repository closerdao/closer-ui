import { TRPCClientError } from '@trpc/client';

import { getErrorStatus } from '../agentChat.helpers';
import { parseMessageFromError } from '../common';
import { postAgentChat, postReportIssue, triggerDeploy } from '../hubEndpoints';
import { trpc } from '../trpc';

jest.mock('../trpc', () => ({
  ...jest.requireActual('../trpc'),
  trpc: {
    agent: { chat: { mutate: jest.fn() } },
    support: { reportIssue: { mutate: jest.fn() } },
    deploy: { trigger: { mutate: jest.fn() } },
  },
}));

const t = trpc as unknown as Record<
  string,
  Record<string, { mutate: jest.Mock }>
>;

beforeEach(() => jest.clearAllMocks());

describe('postAgentChat', () => {
  it('calls agent.chat', async () => {
    t.agent.chat.mutate.mockResolvedValue({ ok: 2 });
    expect(await postAgentChat({ content: 'hi' })).toEqual({ ok: 2 });
    expect(t.agent.chat.mutate).toHaveBeenCalledWith({ content: 'hi' });
  });

  it.each([
    ['UNAUTHORIZED', 401],
    ['FORBIDDEN', 403],
  ])('keeps the %s status on the rejected error', async (code, httpStatus) => {
    t.agent.chat.mutate.mockRejectedValue(
      new TRPCClientError('nope', {
        result: { error: { message: 'nope', data: { code, httpStatus } } },
      } as never),
    );
    const err = await postAgentChat({ content: 'hi' }).catch((e) => e);
    expect(getErrorStatus(err)).toBe(httpStatus);
  });

  it('rejects with an api error when the procedure fails', async () => {
    t.agent.chat.mutate.mockRejectedValue(new Error('boom'));
    await expect(postAgentChat({ content: 'hi' })).rejects.toBeDefined();
  });
});

describe('postReportIssue', () => {
  const body = { message: 'm', userEmail: 'a@b.c' };

  it('calls support.reportIssue', async () => {
    t.support.reportIssue.mutate.mockResolvedValue({});
    await postReportIssue(body);
    expect(t.support.reportIssue.mutate).toHaveBeenCalledWith(body);
  });
});

describe('triggerDeploy', () => {
  it('surfaces the role failure text through parseMessageFromError', async () => {
    const message = 'Must be team or admin to trigger a deploy.';
    t.deploy.trigger.mutate.mockRejectedValue(
      new TRPCClientError(message, {
        result: {
          error: {
            message,
            data: { code: 'INTERNAL_SERVER_ERROR', httpStatus: 500 },
          },
        },
      } as never),
    );
    const err = await triggerDeploy().catch((e) => e);
    expect(parseMessageFromError(err)).toBe(message);
  });

  it('calls deploy.trigger', async () => {
    t.deploy.trigger.mutate.mockResolvedValue({});
    await triggerDeploy();
    expect(t.deploy.trigger.mutate).toHaveBeenCalledWith({});
  });
});
