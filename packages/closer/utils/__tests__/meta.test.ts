import { TRPCClientError } from '@trpc/client';

import { trpcMock } from '../../test/trpcMock';
import { fetchCountries, fetchUrlPreview } from '../meta';

jest.mock('../trpc', () => require('../../test/trpcMock').mockTrpcModule());

const meta = trpcMock.meta;

const portugal = {
  code: 'PT',
  name: 'Portugal',
  latitude: 39.5,
  longitude: -8,
};
const preview = {
  title: 'Closer',
  description: 'Villages',
  image: 'https://closer.earth/og.png',
  url: 'https://closer.earth/?a=1&b=2',
};

beforeEach(() => {
  jest.clearAllMocks();
});

describe('fetchCountries', () => {
  it('calls meta.countries', async () => {
    meta.countries.query.mockResolvedValue([portugal]);

    await expect(fetchCountries()).resolves.toEqual([portugal]);
    expect(meta.countries.query).toHaveBeenCalled();
  });
});

describe('fetchUrlPreview', () => {
  it('calls meta.urlPreview with the url as written', async () => {
    meta.urlPreview.query.mockResolvedValue(preview);

    await expect(fetchUrlPreview(preview.url)).resolves.toBe(preview);
    expect(meta.urlPreview.query).toHaveBeenCalledWith({ url: preview.url });
  });

  it('reshapes a refused URL into the axios error', async () => {
    meta.urlPreview.query.mockRejectedValue(
      new TRPCClientError('This URL cannot be previewed.', {
        result: {
          error: {
            message: 'This URL cannot be previewed.',
            code: -32600,
            data: { code: 'BAD_REQUEST', httpStatus: 400, zodError: null },
          },
        },
      }),
    );

    await expect(fetchUrlPreview('http://10.0.0.1')).rejects.toMatchObject({
      response: {
        status: 400,
        data: { error: 'This URL cannot be previewed.' },
      },
    });
  });
});
