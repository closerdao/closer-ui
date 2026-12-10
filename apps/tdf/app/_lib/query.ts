import { QueryClient } from '@tanstack/react-query';
import { createTRPCClient, httpLink } from '@trpc/client';
import {
  type TRPCOptionsProxy,
  createTRPCOptionsProxy,
} from '@trpc/tanstack-react-query';
import type { AppRouter } from 'closer/api/router';

// Server data is as fresh as the cache it came from, so the browser must not refetch it on mount.
export const makeQueryClient = () =>
  new QueryClient({ defaultOptions: { queries: { staleTime: 5 * 60_000 } } });

let browserQueryClient: QueryClient | undefined;

// Per request on the server, one for the tab in the browser.
export const getQueryClient = () =>
  typeof window === 'undefined'
    ? makeQueryClient()
    : (browserQueryClient ??= makeQueryClient());

export const trpc: TRPCOptionsProxy<AppRouter> = createTRPCOptionsProxy({
  client: createTRPCClient<AppRouter>({
    links: [httpLink({ url: process.env.NEXT_PUBLIC_TRPC_URL ?? '' })],
  }),
  queryClient: getQueryClient,
});
