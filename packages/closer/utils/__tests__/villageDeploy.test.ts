import { Village } from '../../types/village';
import { trpc } from '../trpc';
import {
  deployVillageToCloser,
  fetchVillageCreatedBy,
  isValidVillageSubdomain,
  isVillageSubdomainTaken,
  normalizeVillageSubdomain,
  suggestVillageSubdomain,
} from '../village.utils';

jest.mock('../api', () => ({
  __esModule: true,
  formatSearch: (where: unknown) => encodeURIComponent(JSON.stringify(where)),
  invalidateGetCache: jest.fn(),
  cdn: '',
}));

jest.mock('../trpc', () => ({
  ...jest.requireActual('../trpc'),
  trpc: {
    village: {
      list: { query: jest.fn() },
      get: { query: jest.fn() },
      update: { mutate: jest.fn() },
      deploy: { mutate: jest.fn() },
    },
  },
}));

const village = trpc.village as unknown as {
  list: { query: jest.Mock };
  get: { query: jest.Mock };
  update: { mutate: jest.Mock };
  deploy: { mutate: jest.Mock };
};

beforeEach(() => {
  jest.resetAllMocks();
  village.list.query.mockResolvedValue([]);
  village.update.mutate.mockResolvedValue({});
  village.deploy.mutate.mockResolvedValue({});
});

describe('normalizeVillageSubdomain', () => {
  it('turns a village name into a hostname-safe slug', () => {
    expect(normalizeVillageSubdomain('Traditional Dream Factory')).toBe(
      'traditional-dream-factory',
    );
  });

  it('strips characters a hostname rejects and collapses hyphens', () => {
    expect(normalizeVillageSubdomain('  Aldeia -- do Sul!  ')).toBe(
      'aldeia-do-sul',
    );
  });

  it('caps the length without leaving a dangling hyphen', () => {
    const normalized = normalizeVillageSubdomain(
      'a-very-long-village-name-that-keeps-going-and-going',
    );
    expect(normalized.length).toBeLessThanOrEqual(25);
    expect(normalized.endsWith('-')).toBe(false);
  });
});

describe('isValidVillageSubdomain', () => {
  it.each(['tdf', 'my-village', 'a1b', 'a'.repeat(25)])(
    'accepts %s',
    (value) => {
      expect(isValidVillageSubdomain(value)).toBe(true);
    },
  );

  it.each([
    'ab',
    '-abc',
    'abc-',
    'UPPER',
    'my village',
    'www',
    'api',
    '',
    'a'.repeat(26),
  ])('rejects %s', (value) => {
    expect(isValidVillageSubdomain(value)).toBe(false);
  });
});

describe('suggestVillageSubdomain', () => {
  it('prefers the existing slug over the name', () => {
    expect(
      suggestVillageSubdomain({
        slug: 'tdf',
        name: 'Dream Factory',
      } as Village),
    ).toBe('tdf');
    expect(suggestVillageSubdomain({ name: 'Dream Factory' } as Village)).toBe(
      'dream-factory',
    );
  });
});

describe('isVillageSubdomainTaken', () => {
  it('is taken when another village answers to the slug', async () => {
    village.list.query.mockResolvedValueOnce([{ _id: 'other' }]);
    await expect(isVillageSubdomainTaken('tdf', 'mine')).resolves.toBe(true);
    expect(village.list.query).toHaveBeenCalledWith({
      slug: 'tdf',
      excludeId: 'mine',
      limit: 1,
    });
  });

  it('reads as free when the directory cannot be reached', async () => {
    village.list.query.mockRejectedValueOnce(new Error('offline'));
    await expect(isVillageSubdomainTaken('tdf')).resolves.toBe(false);
  });
});

describe('deployVillageToCloser', () => {
  it('files the deploy request under the chosen address', async () => {
    village.update.mutate.mockResolvedValueOnce({ _id: 'v1', slug: 'tdf' });
    village.deploy.mutate.mockResolvedValueOnce({
      results: {
        _id: 'v1',
        slug: 'tdf',
        onboardingStatus: 'deploy_requested',
      },
    });

    const result = await deployVillageToCloser('v1', 'tdf');

    expect(village.update.mutate).toHaveBeenCalledWith({
      idOrSlug: 'v1',
      data: { slug: 'tdf', appUrl: 'https://tdf.closer.earth' },
    });
    expect(village.deploy.mutate).toHaveBeenCalledWith({
      id: 'v1',
      notes: 'Requested address: tdf.closer.earth',
    });
    expect(result).toEqual({
      _id: 'v1',
      slug: 'tdf',
      onboardingStatus: 'deploy_requested',
    });
  });

  it('refetches when the deploy response carries no village', async () => {
    village.update.mutate.mockResolvedValueOnce({
      _id: 'v1',
      slug: 'tdf',
      onboardingStatus: 'subscribed',
    });
    village.deploy.mutate.mockResolvedValueOnce({
      warning: 'procurement_unreachable',
    });
    village.get.query.mockResolvedValueOnce({
      _id: 'v1',
      slug: 'tdf',
      onboardingStatus: 'deploy_requested',
    });

    const result = await deployVillageToCloser('v1', 'tdf');

    expect(result.onboardingStatus).toBe('deploy_requested');
    expect(village.get.query).toHaveBeenCalledWith({ idOrSlug: 'v1' });
  });

  it('does not keep the pre-deploy status when refetch also fails', async () => {
    village.update.mutate.mockResolvedValueOnce({
      _id: 'v1',
      slug: 'tdf',
      onboardingStatus: 'subscribed',
    });
    village.deploy.mutate.mockResolvedValueOnce({
      warning: 'procurement_unreachable',
    });
    village.get.query.mockRejectedValueOnce(new Error('offline'));

    const result = await deployVillageToCloser('v1', 'tdf');

    expect(result).toEqual({
      _id: 'v1',
      slug: 'tdf',
      onboardingStatus: 'deploy_requested',
    });
  });
});

describe('fetchVillageCreatedBy', () => {
  it('returns the first village the user created, or null', async () => {
    const expectedInput = { createdBy: 'u1', limit: 1 };
    village.list.query.mockResolvedValueOnce([{ _id: 'v1' }]);
    await expect(fetchVillageCreatedBy('u1')).resolves.toEqual({ _id: 'v1' });
    expect(village.list.query).toHaveBeenNthCalledWith(1, expectedInput);

    village.list.query.mockResolvedValueOnce([]);
    await expect(fetchVillageCreatedBy('u1')).resolves.toBeNull();
    expect(village.list.query).toHaveBeenNthCalledWith(2, expectedInput);
  });

  it('is null without a user id, without touching the API', async () => {
    await expect(fetchVillageCreatedBy(undefined)).resolves.toBeNull();
    expect(village.list.query).not.toHaveBeenCalled();
  });
});
