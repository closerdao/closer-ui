import 'server-only';
import { cache } from 'react';

import { type TRPCClient, createTRPCClient, httpLink } from '@trpc/client';
import {
  type TRPCOptionsProxy,
  createTRPCOptionsProxy,
} from '@trpc/tanstack-react-query';
import type { AppRouter } from 'closer/api/router';

import { makeQueryClient } from './query';

export const VILLAGE_TAG = 'village';
export const REVALIDATE_SECONDS = 300;

export const getServerQueryClient = cache(makeQueryClient);

// Every read goes through Next's data cache: one upstream call per REVALIDATE_SECONDS, or until the tag is revalidated.
export const serverClient: TRPCClient<AppRouter> = createTRPCClient({
  links: [
    httpLink({
      url: process.env.NEXT_PUBLIC_TRPC_URL ?? '',
      fetch: (url, init) =>
        fetch(url, {
          ...init,
          // shortcut: tRPC's per-call AbortSignal makes Next skip the cache, so it is dropped; add a timeout wrapper if the API can hang.
          signal: undefined,
          next: { revalidate: REVALIDATE_SECONDS, tags: [VILLAGE_TAG] },
        }),
    }),
  ],
});

export const serverTrpc: TRPCOptionsProxy<AppRouter> = createTRPCOptionsProxy({
  client: serverClient,
  queryClient: getServerQueryClient,
});
