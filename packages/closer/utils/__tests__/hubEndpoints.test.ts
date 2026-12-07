import { TRPCClientError } from '@trpc/client';

import { trpcMock } from '../../test/trpcMock';
import { getErrorStatus } from '../agentChat.helpers';
import { parseMessageFromError } from '../common';
import { postAgentChat, postReportIssue, triggerDeploy } from '../hubEndpoints';

jest.mock('../trpc', () => require('../../test/trpcMock').mockTrpcModule());

beforeEach(() => jest.clearAllMocks());

describe('postAgentChat', () => {
  it('calls agent.chat', async () => {
    trpcMock.agent.chat.mutate.mockResolvedValue({ room: 'r1' });
    expect(await postAgentChat({ content: 'hi' })).toEqual({ room: 'r1' });
    expect(trpcMock.agent.chat.mutate).toHaveBeenCalledWith({ content: 'hi' });
  });

  it.each([
    ['UNAUTHORIZED', 401],
    ['FORBIDDEN', 403],
  ])('keeps the %s status on the rejected error', async (code, httpStatus) => {
    trpcMock.agent.chat.mutate.mockRejectedValue(
      new TRPCClientError('nope', {
        result: { error: { message: 'nope', data: { code, httpStatus } } },
      } as never),
    );
    const err = await postAgentChat({ content: 'hi' }).catch((e) => e);
    expect(getErrorStatus(err)).toBe(httpStatus);
  });

  it('rejects with an api error when the procedure fails', async () => {
    trpcMock.agent.chat.mutate.mockRejectedValue(new Error('boom'));
    await expect(postAgentChat({ content: 'hi' })).rejects.toBeDefined();
  });
});

describe('postReportIssue', () => {
  const body = { message: 'm', userEmail: 'a@b.c' };

  it('calls support.reportIssue', async () => {
    trpcMock.support.reportIssue.mutate.mockResolvedValue({});
    await postReportIssue(body);
    expect(trpcMock.support.reportIssue.mutate).toHaveBeenCalledWith(body);
  });
});

describe('triggerDeploy', () => {
  it('surfaces the role failure text through parseMessageFromError', async () => {
    const message = 'Must be team or admin to trigger a deploy.';
    trpcMock.deploy.trigger.mutate.mockRejectedValue(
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
    trpcMock.deploy.trigger.mutate.mockResolvedValue({});
    await triggerDeploy();
    expect(trpcMock.deploy.trigger.mutate).toHaveBeenCalledWith({});
  });
});
