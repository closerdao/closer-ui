import { trpc, trpcFor } from '../utils/trpc';
import { plainTrpc } from '../utils/trpcBase';
import {
  calledProcedures,
  resetTrpcMock,
  trpcForMock,
  trpcMock,
} from './trpcMock';

jest.mock('../utils/trpc', () => require('./trpcMock').mockTrpcModule());
jest.mock('../utils/trpcBase', () =>
  require('./trpcMock').mockTrpcBaseModule(),
);

describe('trpcMock', () => {
  beforeEach(() => jest.resetAllMocks());

  it('is the trpc client the code under test imports', async () => {
    trpcMock.food.list.query.mockResolvedValue(['soup']);

    await expect(trpc.food.list.query({})).resolves.toEqual(['soup']);
    expect(trpcMock.food.list.query).toHaveBeenCalledWith({});
  });

  it('hands out the same mock for the same path', () => {
    expect(trpcMock.food.list.query).toBe(trpcMock.food.list.query);
    expect(trpcMock.food.list.query).not.toBe(trpcMock.food.get.query);
  });

  it('rejects a call nobody mocked, naming the procedure', async () => {
    await expect(trpc.food.get.query({ idOrSlug: 'x' })).rejects.toThrow(
      'trpc.food.get.query was called but no test mocked it',
    );
  });

  it('stays loud after a value is reset away', async () => {
    trpcMock.food.list.query.mockResolvedValue([]);
    jest.resetAllMocks();

    await expect(trpc.food.list.query({})).rejects.toThrow(
      'trpc.food.list.query',
    );
  });

  it('forgets every value on resetTrpcMock, which runs after each test', async () => {
    trpcMock.food.list.query.mockResolvedValue(['soup']);
    trpcFor('tok');
    resetTrpcMock();

    await expect(trpc.food.list.query({})).rejects.toThrow(
      'trpc.food.list.query was called but no test mocked it',
    );
    expect(trpcFor).not.toHaveBeenCalled();
  });

  it('keeps values through clearAllMocks and forgets the calls', async () => {
    trpcMock.food.list.query.mockResolvedValue(['soup']);
    await trpc.food.list.query({});
    jest.clearAllMocks();

    expect(trpcMock.food.list.query).not.toHaveBeenCalled();
    await expect(trpc.food.list.query({})).resolves.toEqual(['soup']);
  });

  it('is not mistaken for a promise', async () => {
    await expect(Promise.resolve(trpcMock.food)).resolves.toBe(trpcMock.food);
  });

  it('lists the procedures called since the last clear', async () => {
    trpcMock.food.list.query.mockResolvedValue([]);
    trpcMock.food.update.mutate.mockResolvedValue({});
    await trpc.food.list.query({});
    expect(calledProcedures()).toEqual(['trpc.food.list.query']);

    jest.clearAllMocks();
    expect(calledProcedures()).toEqual([]);
  });

  it('gives trpcFor its own client and records the token', async () => {
    trpcForMock.food.get.query.mockResolvedValue({ _id: 'f1' });

    await expect(
      trpcFor('tok').food.get.query({ idOrSlug: 'f1' }),
    ).resolves.toEqual({ _id: 'f1' });
    expect(trpcFor).toHaveBeenCalledWith('tok');
    expect(trpcMock.food.get.query).not.toHaveBeenCalled();
  });

  it('answers plainTrpc() with the trpc mock', async () => {
    trpcMock.auth.logout.mutate.mockResolvedValue({});

    await plainTrpc().auth.logout.mutate({ refresh_token: 'r' });
    expect(plainTrpc).toHaveBeenCalledWith();
    expect(trpcMock.auth.logout.mutate).toHaveBeenCalledWith({
      refresh_token: 'r',
    });
  });
});
