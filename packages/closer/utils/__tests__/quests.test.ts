import { TRPCClientError } from '@trpc/client';
import type { NextApiRequest } from 'next';

import { trpcForMock, trpcMock } from '../../test/trpcMock';
import { invalidateGetCache } from '../api';
import {
  createQuest,
  deleteQuest,
  disqualifyQuestEntry,
  drawQuest,
  getMyQuestActions,
  getQuest,
  getQuestActions,
  getQuestAudit,
  getQuestEntries,
  getQuestLeaderboard,
  getQuestMe,
  getQuests,
  lockQuest,
  publishQuest,
  settleQuest,
  submitQuestAction,
  updateQuest,
  verifyQuestAction,
} from '../quests.api';
import { trpcFor } from '../trpc';

jest.mock('../api', () => ({
  __esModule: true,
  invalidateGetCache: jest.fn(),
}));

jest.mock('../users', () => ({ fetchUsers: jest.fn() }));

jest.mock('../trpc', () => require('../../test/trpcMock').mockTrpcModule());

type Procedures = Record<string, { query: jest.Mock } & { mutate: jest.Mock }>;
const mockQuest = trpcMock.quest;
const mockedInvalidate = invalidateGetCache as jest.Mock;

const req = {
  cookies: { access_token: 'cookie-token' },
} as never as NextApiRequest;

// Stored before the credits rename; reads hand back "credits".
const raffle = {
  _id: 'q1',
  slug: 'citizen-raffle',
  status: 'live',
  prize: { eachAction: { kind: 'currency', amount: 5, cur: 'carrots' } },
};
const normalized = {
  ...raffle,
  prize: { eachAction: { kind: 'currency', amount: 5, cur: 'credits' } },
};
const action = { _id: 'a1', questId: 'q1', status: 'pending' };
const entry = { _id: 'e1', questId: 'q1', ticketCount: 3 };

const trpcError = (code: string, httpStatus: number, message: string) =>
  new TRPCClientError(message, {
    result: {
      error: {
        message,
        code: -32004,
        data: { code, httpStatus, zodError: null },
      },
    },
  });

beforeEach(() => {
  jest.clearAllMocks();
});

describe('on tRPC', () => {
  it('lists with quest.list and the UI defaults', async () => {
    mockQuest.list.query.mockResolvedValue([raffle]);
    await expect(
      getQuests({ status: ['scheduled', 'draft'] }),
    ).resolves.toEqual([normalized]);
    expect(mockQuest.list.query).toHaveBeenCalledWith({
      status: ['scheduled', 'draft'],
      category: undefined,
      limit: 50,
      page: undefined,
      sortBy: '-start',
    });
  });

  it('lists on a server render with the cookie token', async () => {
    trpcForMock.quest.list.query.mockResolvedValue([]);
    await getQuests({ status: ['live'], req });
    expect(trpcFor).toHaveBeenCalledWith('cookie-token');
    expect(trpcForMock.quest.list.query).toHaveBeenCalled();
    expect(mockQuest.list.query).not.toHaveBeenCalled();
  });

  it('reads one with quest.get on a server render', async () => {
    trpcForMock.quest.get.query.mockResolvedValue(raffle);
    await expect(getQuest('citizen-raffle', { req })).resolves.toEqual(
      normalized,
    );
    expect(trpcForMock.quest.get.query).toHaveBeenCalledWith({
      idOrSlug: 'citizen-raffle',
    });
  });

  it("rejects a missing quest with legacy's 404", async () => {
    mockQuest.get.query.mockRejectedValue(
      trpcError('NOT_FOUND', 404, 'Quest not found'),
    );
    await expect(getQuest('gone')).rejects.toMatchObject({
      message: 'Request failed with status code 404',
      response: { status: 404 },
    });
  });

  it('reads the caller view with quest.mine', async () => {
    mockQuest.mine.query.mockResolvedValue({ eligible: true });
    await expect(getQuestMe('citizen-raffle')).resolves.toEqual({
      eligible: true,
    });
    expect(mockQuest.mine.query).toHaveBeenCalledWith({
      idOrSlug: 'citizen-raffle',
    });
  });

  it('reads standings with quest.leaderboard', async () => {
    mockQuest.leaderboard.query.mockResolvedValue({ top: [] });
    await getQuestLeaderboard('citizen-raffle', { limit: 10 });
    expect(mockQuest.leaderboard.query).toHaveBeenCalledWith({
      idOrSlug: 'citizen-raffle',
      limit: 10,
      includeMe: true,
    });
  });

  it('submits with quest.submitAction and drops cached reads', async () => {
    mockQuest.submitAction.mutate.mockResolvedValue(action);
    await expect(
      submitQuestAction('citizen-raffle', { sourceKey: 'manual' }),
    ).resolves.toEqual(action);
    expect(mockQuest.submitAction.mutate).toHaveBeenCalledWith({
      idOrSlug: 'citizen-raffle',
      sourceKey: 'manual',
      proof: undefined,
    });
    expect(mockedInvalidate).toHaveBeenCalledWith('/quest');
  });

  it("reads the member's actions with quest.actions", async () => {
    mockQuest.actions.query.mockResolvedValue([action]);
    await expect(getMyQuestActions('q1')).resolves.toEqual([action]);
    expect(mockQuest.actions.query).toHaveBeenCalledWith({
      questId: 'q1',
      limit: 100,
      sortBy: '-created',
    });
  });

  it('reads the review queue with quest.actions and a status', async () => {
    mockQuest.actions.query.mockResolvedValue([action]);
    await getQuestActions('q1', { status: 'pending' });
    expect(mockQuest.actions.query).toHaveBeenCalledWith({
      questId: 'q1',
      status: 'pending',
      limit: 100,
      sortBy: '-created',
    });
  });

  it('reads entries with quest.entries', async () => {
    mockQuest.entries.query.mockResolvedValue([entry]);
    await expect(getQuestEntries('q1')).resolves.toEqual([entry]);
    expect(mockQuest.entries.query).toHaveBeenCalledWith({
      questId: 'q1',
      limit: 200,
      sortBy: '-ticketCount',
    });
  });

  it('reads the audit with quest.audit on a server render', async () => {
    trpcForMock.quest.audit.query.mockResolvedValue({ totalTickets: 3 });
    await expect(getQuestAudit('citizen-raffle', { req })).resolves.toEqual({
      totalTickets: 3,
    });
    expect(trpcForMock.quest.audit.query).toHaveBeenCalledWith({
      idOrSlug: 'citizen-raffle',
    });
  });

  it('creates with quest.create', async () => {
    mockQuest.create.mutate.mockResolvedValue(raffle);
    await expect(createQuest({ title: 'Raffle' })).resolves.toEqual(normalized);
    expect(mockQuest.create.mutate).toHaveBeenCalledWith({ title: 'Raffle' });
    expect(mockedInvalidate).toHaveBeenCalledWith('/quest');
  });

  it("surfaces a failed create's message", async () => {
    mockQuest.create.mutate.mockRejectedValue(
      trpcError('BAD_REQUEST', 400, 'Duplicate entry.'),
    );
    await expect(createQuest({ title: 'Raffle' })).rejects.toMatchObject({
      response: { data: { error: 'Duplicate entry.' } },
    });
  });

  it('updates with quest.update', async () => {
    mockQuest.update.mutate.mockResolvedValue(raffle);
    await expect(
      updateQuest('citizen-raffle', { title: 'Raffle' }),
    ).resolves.toEqual(normalized);
    expect(mockQuest.update.mutate).toHaveBeenCalledWith({
      idOrSlug: 'citizen-raffle',
      data: { title: 'Raffle' },
    });
  });

  it('publishes a draft with one quest.update per step', async () => {
    mockQuest.update.mutate.mockResolvedValue(raffle);
    await publishQuest('citizen-raffle', 'draft');
    expect(
      mockQuest.update.mutate.mock.calls.map(([input]) => input.data),
    ).toEqual([{ status: 'scheduled' }, { status: 'live' }]);
  });

  it('deletes with quest.remove', async () => {
    mockQuest.remove.mutate.mockResolvedValue({ deleted: true });
    await deleteQuest('q1');
    expect(mockQuest.remove.mutate).toHaveBeenCalledWith({ id: 'q1' });
    expect(mockedInvalidate).toHaveBeenCalledWith('/quest');
  });

  it('verifies with quest.verifyAction', async () => {
    mockQuest.verifyAction.mutate.mockResolvedValue(action);
    await verifyQuestAction('citizen-raffle', 'a1', { decision: 'rejected' });
    expect(mockQuest.verifyAction.mutate).toHaveBeenCalledWith({
      idOrSlug: 'citizen-raffle',
      actionId: 'a1',
      decision: 'rejected',
      note: undefined,
    });
  });

  it('disqualifies with quest.disqualify', async () => {
    mockQuest.disqualify.mutate.mockResolvedValue(entry);
    await disqualifyQuestEntry('citizen-raffle', 'e1', 'duplicate');
    expect(mockQuest.disqualify.mutate).toHaveBeenCalledWith({
      idOrSlug: 'citizen-raffle',
      entryId: 'e1',
      reason: 'duplicate',
    });
  });

  it('locks with quest.lock', async () => {
    mockQuest.lock.mutate.mockResolvedValue(raffle);
    await expect(lockQuest('citizen-raffle', { force: true })).resolves.toEqual(
      normalized,
    );
    expect(mockQuest.lock.mutate).toHaveBeenCalledWith({
      idOrSlug: 'citizen-raffle',
      force: true,
    });
  });

  it('draws with quest.draw', async () => {
    mockQuest.draw.mutate.mockResolvedValue(raffle);
    await expect(
      drawQuest('citizen-raffle', { seed: 'block-1' }),
    ).resolves.toEqual(normalized);
    expect(mockQuest.draw.mutate).toHaveBeenCalledWith({
      idOrSlug: 'citizen-raffle',
      seed: 'block-1',
    });
  });

  it('settles with quest.settle', async () => {
    mockQuest.settle.mutate.mockResolvedValue(raffle);
    await expect(settleQuest('citizen-raffle')).resolves.toEqual(normalized);
    expect(mockQuest.settle.mutate).toHaveBeenCalledWith({
      idOrSlug: 'citizen-raffle',
    });
  });
});
