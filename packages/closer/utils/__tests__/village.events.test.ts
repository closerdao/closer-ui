import axios from 'axios';

import { fetchVillageEvents } from '../village.utils';

const get = jest.spyOn(axios, 'get');
const fest = { _id: 'e1', name: 'Fest' };

describe('fetchVillageEvents', () => {
  beforeEach(() => get.mockReset());

  it('reads the tRPC list first and drops hidden placeholders', async () => {
    get.mockResolvedValueOnce({ data: { result: { data: [fest, {}] } } });

    await expect(
      fetchVillageEvents('https://api.village.test/', 2),
    ).resolves.toEqual([fest]);

    expect(get).toHaveBeenCalledTimes(1);
    const url = new URL(get.mock.calls[0][0]);
    expect(url.origin + url.pathname).toBe(
      'https://api.village.test/trpc/event.list',
    );
    expect(JSON.parse(url.searchParams.get('input') as string)).toEqual({
      endAfter: expect.any(String),
      sortBy: 'start',
      limit: 2,
    });
  });

  it('falls back to the legacy REST list', async () => {
    get.mockRejectedValueOnce(new Error('404'));
    get.mockResolvedValueOnce({ data: { results: [fest] } });

    await expect(
      fetchVillageEvents('https://api.village.test'),
    ).resolves.toEqual([fest]);
    expect(get.mock.calls[1][0]).toMatch(
      /^https:\/\/api\.village\.test\/event\?where=.*&sort_by=start&limit=3$/,
    );
    const where = new URL(get.mock.calls[1][0]).searchParams.get('where');
    expect(JSON.parse(where as string)).toEqual({
      end: { $gt: expect.any(String) },
    });
  });

  it('returns nothing when no API answers or the URL is unusable', async () => {
    get.mockRejectedValue(new Error('down'));

    await expect(
      fetchVillageEvents('https://api.village.test'),
    ).resolves.toEqual([]);
    expect(get).toHaveBeenCalledTimes(3);
    await expect(fetchVillageEvents('village.test')).resolves.toEqual([]);
  });
});
