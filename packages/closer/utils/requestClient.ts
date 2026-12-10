import type { TRPCClient } from '@trpc/client';
import type { NextApiRequest } from 'next';

import type { AppRouter } from '../api/router';
import { getBearerToken } from './authHeaders.helpers';
import { trpc, trpcFor } from './trpc';

// A server render gets its own client with the cookie token; the browser's shared one cannot see it.
export const clientFor = (req?: NextApiRequest): TRPCClient<AppRouter> =>
  req ? trpcFor(getBearerToken(req)) : trpc;
