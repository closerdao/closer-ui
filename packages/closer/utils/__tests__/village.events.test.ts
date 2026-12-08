import { fetchVillageEvents } from '../village.utils';

const fest = { _id: 'e1', name: 'Fest' };
const fetchMock = jest.fn();
const realFetch = global.fetch;

beforeEach(() => {
  fetchMock.mockReset();
  global.fetch = fetchMock;
});
afterAll(() => {
  global.fetch = realFetch;
});

const answer = (body: unknown, ok = true) =>
  fetchMock.mockResolvedValueOnce({ ok, json: async () => body });

describe('fetchVillageEvents', () => {
  it('reads the tRPC list and drops hidden placeholders', async () => {
    answer({ result: { data: [fest, {}] } });

    await expect(
      fetchVillageEvents('https://api.village.test/', 2),
    ).resolves.toEqual([fest]);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const url = new URL(fetchMock.mock.calls[0][0]);
    expect(url.origin + url.pathname).toBe(
      'https://api.village.test/trpc/event.list',
    );
    expect(JSON.parse(url.searchParams.get('input') as string)).toEqual({
      endAfter: expect.any(String),
      sortBy: 'start',
      limit: 2,
    });
  });

  it('accepts a URL that already ends in /trpc', async () => {
    answer({ result: { data: [fest] } });

    await expect(
      fetchVillageEvents('https://api.village.test/trpc'),
    ).resolves.toEqual([fest]);
    expect(fetchMock.mock.calls[0][0]).toMatch(
      /^https:\/\/api\.village\.test\/trpc\/event\.list\?/,
    );
  });

  it('returns nothing when the API fails or the URL is unusable', async () => {
    fetchMock.mockRejectedValueOnce(new Error('down'));
    await expect(
      fetchVillageEvents('https://api.village.test'),
    ).resolves.toEqual([]);

    answer({ error: 'nope' }, false);
    await expect(
      fetchVillageEvents('https://api.village.test'),
    ).resolves.toEqual([]);

    await expect(fetchVillageEvents('village.test')).resolves.toEqual([]);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});
