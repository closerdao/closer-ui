import { trpcMock } from '../../test/trpcMock';
import {
  createQuest,
  drawQuest,
  lockQuest,
  settleQuest,
  updateQuest,
  verifyQuestAction,
} from '../quests.api';

// Writes drop the cached `/quest` reads so a quest admin never sees a stale state.
const invalidateGetCache = jest.fn();

jest.mock('../api', () => ({
  __esModule: true,
  invalidateGetCache: (...args: unknown[]) =>
    invalidateGetCache(...(args as [])),
}));

jest.mock('../trpc', () => require('../../test/trpcMock').mockTrpcModule());
beforeEach(() => {
  for (const write of [
    'create',
    'update',
    'lock',
    'draw',
    'settle',
    'verifyAction',
  ] as const)
    trpcMock.quest[write].mutate.mockResolvedValue({});
});

describe('writes that must drop what they invalidated', () => {
  beforeEach(() => invalidateGetCache.mockClear());

  test.each([
    ['create', () => createQuest({ title: 'x' })],
    ['update', () => updateQuest('citizen-raffle', { title: 'x' })],
    ['lock', () => lockQuest('citizen-raffle')],
    ['draw', () => drawQuest('citizen-raffle')],
    ['settle', () => settleQuest('citizen-raffle')],
    [
      'verify',
      () => verifyQuestAction('citizen-raffle', 'a1', { decision: 'verified' }),
    ],
  ])('%s clears the cached quest reads', async (_name, run) => {
    await run();
    expect(invalidateGetCache).toHaveBeenCalledWith('/quest');
  });
});
