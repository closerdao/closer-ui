import { uploadFaviconImage } from '../faviconUpload';

/**
 * The favicon endpoint ships after the UI, so the upload has to survive its
 * absence — but only its absence. See docs/tickets/favicon-upload-api.md.
 */
const file = { name: 'favicon.png', type: 'image/png' } as unknown as File;

describe('tRPC (NEXT_PUBLIC_TRPC_URL set)', () => {
  const fetchMock = jest.fn();
  const realFetch = global.fetch;

  beforeEach(() => {
    process.env.NEXT_PUBLIC_TRPC_URL = 'http://api.test/trpc';
    fetchMock.mockReset();
    global.fetch = fetchMock;
  });
  afterEach(() => {
    delete process.env.NEXT_PUBLIC_TRPC_URL;
    global.fetch = realFetch;
  });

  const respond = (status: number, body: unknown) =>
    fetchMock.mockResolvedValueOnce({
      status,
      ok: status < 400,
      json: async () => body,
    });

  it('stores the id from /upload/favicon on the tRPC origin', async () => {
    respond(201, { results: { _id: '6a1f' } });

    await expect(uploadFaviconImage(file)).resolves.toBe('6a1f');
    expect(fetchMock.mock.calls[0][0]).toBe('http://api.test/upload/favicon');
  });

  it.each([404, 405, 501])(
    'falls back to /upload/file on the tRPC origin when the endpoint answers %i',
    async (status) => {
      respond(status, { error: 'Not found' });
      respond(201, { results: { url: 'https://files.example.com/f.png' } });

      await expect(uploadFaviconImage(file)).resolves.toBe(
        'https://files.example.com/f.png',
      );
      expect(fetchMock.mock.calls[1][0]).toBe('http://api.test/upload/file');
    },
  );

  it('falls back on a non-JSON 404 from a proxy', async () => {
    fetchMock.mockResolvedValueOnce({
      status: 404,
      ok: false,
      json: async () => {
        throw new SyntaxError('Unexpected token <');
      },
    });
    respond(201, { results: { url: 'https://files.example.com/f.png' } });

    await expect(uploadFaviconImage(file)).resolves.toBe(
      'https://files.example.com/f.png',
    );
    expect(fetchMock.mock.calls[1][0]).toBe('http://api.test/upload/file');
  });

  it.each([400, 413, 500])(
    'surfaces a rejected upload (%i) instead of falling back',
    async (status) => {
      respond(status, { error: 'too big' });

      await expect(uploadFaviconImage(file)).rejects.toThrow('too big');
      expect(fetchMock).toHaveBeenCalledTimes(1);
    },
  );

  it('posts the file as form data', async () => {
    respond(201, { results: { _id: '6a1f' } });

    await uploadFaviconImage(file);

    expect(fetchMock.mock.calls[0][1].body).toBeInstanceOf(FormData);
  });
});
