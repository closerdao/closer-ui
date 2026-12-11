/**
 * @jest-environment node
 */
jest.mock('server-only', () => ({}));

type Reply = { status: number; body: unknown };

const missing = (path: string): Reply => ({
  status: 404,
  body: {
    error: {
      message: `No procedure found on path "${path}"`,
      code: -32004,
      data: { code: 'NOT_FOUND', httpStatus: 404, path },
    },
  },
});
const ok = (data: unknown): Reply => ({
  status: 200,
  body: { result: { data } },
});

const fetchMock = jest.fn();
const serveBy = (replies: Record<string, Reply>) =>
  fetchMock.mockImplementation(async (url: string) => {
    const path = new URL(url).pathname.split('/').pop() ?? '';
    const reply = replies[path] ?? { status: 500, body: {} };
    return new Response(JSON.stringify(reply.body), {
      status: reply.status,
      headers: { 'content-type': 'application/json' },
    });
  });
const calledPaths = () =>
  fetchMock.mock.calls.map(([url]) => new URL(url).pathname.split('/').pop());

let loadEventCards: typeof import('./server').loadEventCards;
let loadVillageConfig: typeof import('./server').loadVillageConfig;

beforeAll(() => {
  // The client reads the URL when the module loads.
  process.env.NEXT_PUBLIC_TRPC_URL = 'https://api.village.example/trpc';
  globalThis.fetch = fetchMock as unknown as typeof fetch;
  ({ loadEventCards, loadVillageConfig } = require('./server'));
});
beforeEach(() => fetchMock.mockReset());

const input = { endAfter: '2026-12-11T00:00:00.000Z', limit: 2 };

describe('loadEventCards', () => {
  it('reads the lean event cards, cached under the village tag', async () => {
    serveBy({ 'event.listPublic': ok([{ _id: 'e1', name: 'Fest' }]) });
    expect(await loadEventCards(input)).toEqual([{ _id: 'e1', name: 'Fest' }]);
    expect(calledPaths()).toEqual(['event.listPublic']);
    expect(fetchMock.mock.calls[0][1].next).toEqual({
      revalidate: 300,
      tags: ['village'],
    });
  });

  it('falls back to event.list on an API without the lean read, cut to the card fields', async () => {
    serveBy({
      'event.listPublic': missing('event.listPublic'),
      'event.list': ok([
        { _id: 'e1', name: 'Fest', slug: 'fest', password: 'x', attendees: [] },
      ]),
    });
    expect(await loadEventCards(input)).toEqual([
      { _id: 'e1', name: 'Fest', slug: 'fest' },
    ]);
    expect(calledPaths()).toEqual(['event.listPublic', 'event.list']);
  });

  it('does not fall back when the lean read fails for another reason', async () => {
    serveBy({ 'event.list': ok([]) });
    await expect(loadEventCards(input)).rejects.toThrow();
    expect(calledPaths()).toEqual(['event.listPublic']);
  });
});

describe('loadVillageConfig', () => {
  it('keys config.list rows by slug on an API without config.public', async () => {
    serveBy({
      'config.public': missing('config.public'),
      'config.list': ok([{ slug: 'general', value: { platformName: 'Oak' } }]),
    });
    expect(await loadVillageConfig()).toEqual({
      general: { platformName: 'Oak' },
    });
  });
});
