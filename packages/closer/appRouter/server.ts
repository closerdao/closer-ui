import 'server-only';
import { cache } from 'react';

import {
  type TRPCClient,
  TRPCClientError,
  createTRPCClient,
  httpLink,
} from '@trpc/client';

import type { AppRouter } from '../api/router';

export const VILLAGE_TAG = 'village';
export const REVALIDATE_SECONDS = 300;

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

export type VillageConfig = Record<string, Record<string, any>>;

export type EventCard = Awaited<
  ReturnType<typeof serverClient.event.listPublic.query>
>[number];

export type EventCardsInput = NonNullable<
  Parameters<typeof serverClient.event.listPublic.query>[0]
>;

const EVENT_CARD_FIELDS = [
  '_id',
  'name',
  'slug',
  'description',
  'visual',
  'photo',
  'virtual',
  'location',
  'address',
  'start',
  'end',
] as const;

// An API from before the lean reads has no such procedure; any other failure is real.
const isMissingProcedure = (error: unknown) =>
  error instanceof TRPCClientError &&
  error.data?.code === 'NOT_FOUND' &&
  error.message.startsWith('No procedure found');

export const withLegacyFallback = async <T>(
  lean: () => Promise<T>,
  legacy: () => Promise<T>,
): Promise<T> => {
  try {
    return await lean();
  } catch (error) {
    if (!isMissingProcedure(error)) throw error;
    return legacy();
  }
};

/** The signed-out config buckets, keyed by slug. */
export const loadVillageConfig = cache(async (): Promise<VillageConfig> => {
  const rows = await withLegacyFallback(
    () => serverClient.config.public.query(),
    () => serverClient.config.list.query(),
  );
  return Object.fromEntries(
    (rows as { slug: string; value: Record<string, any> }[]).map((row) => [
      row.slug,
      row.value ?? {},
    ]),
  );
});

/** Event cards; an older API's full documents are cut to the card fields so the page never carries more. */
export const loadEventCards = (input: EventCardsInput): Promise<EventCard[]> =>
  withLegacyFallback(
    () => serverClient.event.listPublic.query(input),
    async () =>
      (await serverClient.event.list.query(input)).map(
        (event) =>
          Object.fromEntries(
            EVENT_CARD_FIELDS.filter((field) => field in event).map((field) => [
              field,
              (event as Record<string, unknown>)[field],
            ]),
          ) as EventCard,
      ),
  );
