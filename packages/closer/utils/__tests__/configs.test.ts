import { trpcMock } from '../../test/trpcMock';
import {
  createConfig,
  fetchConfig,
  fetchConfigs,
  replaceConfig,
  updateConfig,
} from '../configs';

jest.mock('../trpc', () => require('../../test/trpcMock').mockTrpcModule());

const cfg = trpcMock.config;

beforeEach(() => jest.clearAllMocks());

describe('config procedures', () => {
  it('calls each procedure and wraps the result as a `{ data: { results } }` body', async () => {
    cfg.list.query.mockResolvedValue([{ slug: 'a' }]);
    cfg.get.query.mockResolvedValue({ slug: 'a' });
    cfg.create.mutate.mockResolvedValue({ slug: 'a' });
    cfg.update.mutate.mockResolvedValue({ slug: 'a' });
    cfg.replace.mutate.mockResolvedValue({ slug: 'a' });

    await expect(
      fetchConfigs({ sort_by: '-created', limit: 100 }),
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
