import {
  createConfig,
  fetchConfig,
  fetchConfigs,
  replaceConfig,
  updateConfig,
} from '../configs';
import { trpc } from '../trpc';

jest.mock('../trpc', () => ({
  ...jest.requireActual('../trpc'),
  trpc: {
    config: {
      list: { query: jest.fn() },
      get: { query: jest.fn() },
      create: { mutate: jest.fn() },
      update: { mutate: jest.fn() },
      replace: { mutate: jest.fn() },
    },
  },
}));

const cfg = trpc.config as unknown as Record<string, Record<string, jest.Mock>>;

beforeEach(() => jest.clearAllMocks());

describe('with tRPC on', () => {
  it('calls each procedure and wraps the result as an axios body', async () => {
    cfg.list.query.mockResolvedValue([{ slug: 'a' }]);
    cfg.get.query.mockResolvedValue({ slug: 'a' });
    cfg.create.mutate.mockResolvedValue({ slug: 'a' });
    cfg.update.mutate.mockResolvedValue({ slug: 'a' });
    cfg.replace.mutate.mockResolvedValue({ slug: 'a' });

    await expect(
      fetchConfigs({ sort_by: '-created', limit: 100 }, false),
    ).resolves.toEqual({
      data: { results: [{ slug: 'a' }] },
    });
    expect(cfg.list.query).toHaveBeenCalledWith({
      limit: 100,
      sortBy: '-created',
    });
    await expect(fetchConfig('a')).resolves.toEqual({
      data: { results: { slug: 'a' } },
    });
    expect(cfg.get.query).toHaveBeenCalledWith({ idOrSlug: 'a' });
    await createConfig({ slug: 'a' });
    expect(cfg.create.mutate).toHaveBeenCalledWith({ slug: 'a' });
    await updateConfig('a', { value: 1 });
    expect(cfg.update.mutate).toHaveBeenCalledWith({
      idOrSlug: 'a',
      data: { value: 1 },
    });
    await replaceConfig('a', { value: 1 });
    expect(cfg.replace.mutate).toHaveBeenCalledWith({
      idOrSlug: 'a',
      data: { value: 1 },
    });
  });
});
