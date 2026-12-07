import type { InternalAxiosRequestConfig } from 'axios';

import api from '../api';

// Axios would otherwise serialize a nested `where` as where[a][$in]=..., which the legacy API cannot read.
it('sends an object `where` param as JSON on the wire', async () => {
  const sent: InternalAxiosRequestConfig[] = [];
  api.defaults.adapter = async (config) => {
    sent.push(config);
    return { data: {}, status: 200, statusText: 'OK', headers: {}, config };
  };
  const where = { $and: [{ status: { $in: ['paid'] } }] };

  await api.get('/count/sale', { params: { where, limit: 2 } });
  await api.get('/sale', { params: { where: 'already-json' } });

  const [object, string] = sent.map((config) => new URL(api.getUri(config)));
  expect(object.searchParams.get('where')).toBe(JSON.stringify(where));
  expect(object.searchParams.get('limit')).toBe('2');
  expect(string.searchParams.get('where')).toBe('already-json');
});
