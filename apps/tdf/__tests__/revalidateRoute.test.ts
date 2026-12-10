import { revalidateTag } from 'next/cache';

import { POST } from '../app/api/revalidate/route';

jest.mock('next/cache', () => ({ revalidateTag: jest.fn() }));
jest.mock('server-only', () => ({}));

// jsdom has no fetch API, and the shared jest setup needs jsdom.
class FakeResponse {
  status: number;
  constructor(_body: unknown, init?: { status?: number }) {
    this.status = init?.status ?? 200;
  }
  static json = (body: unknown) => new FakeResponse(body);
}
(globalThis as any).Response = FakeResponse;

const post = (secret?: string) =>
  POST({ headers: { get: () => secret ?? null } } as unknown as Request);

describe('POST /api/revalidate', () => {
  afterEach(() => {
    delete process.env.REVALIDATE_SECRET;
    jest.clearAllMocks();
  });

  it('refuses when no secret is configured, even with a matching empty header', async () => {
    expect((await post()).status).toBe(401);
    expect(revalidateTag).not.toHaveBeenCalled();
  });

  it('refuses a wrong secret', async () => {
    process.env.REVALIDATE_SECRET = 'right';
    expect((await post('wrong')).status).toBe(401);
    expect(revalidateTag).not.toHaveBeenCalled();
  });

  it('revalidates the village tag for the right secret', async () => {
    process.env.REVALIDATE_SECRET = 'right';
    expect((await post('right')).status).toBe(200);
    expect(revalidateTag).toHaveBeenCalledWith('village', { expire: 0 });
  });
});
