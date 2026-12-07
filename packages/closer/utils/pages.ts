import { useCallback, useState } from 'react';

import { TRPCClientError } from '@trpc/client';

import type { PageListItem } from './standardPages';
import { throwApiError, trpc } from './trpc';

type PageRecord = Record<string, unknown>;
export type SavedPage = PageRecord & { _id?: string };
type CreateInput = Parameters<typeof trpc.page.create.mutate>[0];
type UpdateInput = Parameters<typeof trpc.page.update.mutate>[0]['data'];

type Platform = Record<string, any>;

// Legacy `GET /page?where={slug}&limit=1`: the first match, null when there is none.
export const fetchPageRecordBySlug = async (
  slug: string,
  options?: { cache: false },
): Promise<PageRecord | null> => {
  return trpc.page.bySlug.query({ slug }).catch(throwApiError);
};

export const fetchPageRecordById = async (
  id: string,
): Promise<PageRecord | undefined> => {
  return trpc.page.get.query({ id }).catch(throwApiError);
};

// Legacy `GET /page?limit=N` in the API's default order; `{}` stands for a page the caller cannot read.
export const fetchPages = async (
  limit: number,
  options?: { cache: false },
): Promise<PageRecord[] | undefined> => {
  return trpc.page.list.query({ limit }).catch(throwApiError);
};

export const createPageRecord = async (
  platform: Platform,
  data: PageRecord,
): Promise<SavedPage | undefined> => {
  return trpc.page.create.mutate(data as CreateInput).catch(throwApiError);
};

export const updatePageRecord = async (
  platform: Platform,
  id: string,
  data: PageRecord,
): Promise<SavedPage | undefined> => {
  return trpc.page.update
    .mutate({ id, data: data as UpdateInput })
    .catch(throwApiError);
};

export const deletePageRecord = async (id: string): Promise<void> => {
  await trpc.page.remove.mutate({ id }).catch(throwApiError);
};

interface PublishResult {
  results?: unknown;
  localization?: { locales?: string[]; errors?: Record<string, string> };
}

const apiError = (status: number, message: string) =>
  Object.assign(new Error(message), {
    response: { status, data: { error: message } },
  });

// Legacy answered a non-editor 401 `Unauthorized`; toApiError would rewrite the API's `Page validation failed:` text from its zodError.
const throwPageAiError = (error: unknown): never => {
  if (error instanceof TRPCClientError) {
    if ((error.data as { code?: string } | undefined)?.code === 'FORBIDDEN') {
      throw apiError(401, 'Unauthorized');
    }
    if (error.message.startsWith('Page validation failed:')) {
      throw apiError(400, error.message);
    }
  }
  return throwApiError(error);
};

export const generatePage = async (
  platform: Platform,
  prompt: string,
): Promise<{ results?: unknown } | undefined> => {
  const results = await trpc.page.generate
    .mutate({ prompt })
    .catch(throwPageAiError);
  return { results };
};

export const editPage = async (
  id: string,
  prompt: string,
): Promise<{ results?: unknown }> => {
  const results = await trpc.page.edit
    .mutate({ id, prompt })
    .catch(throwPageAiError);
  return { results };
};

export const publishPage = async (
  id: string,
  body: { locales: string[]; localize: boolean },
): Promise<PublishResult> => {
  const { page, localization } = await trpc.page.publish
    .mutate({ id, ...body })
    .catch(throwPageAiError);
  return { results: page, localization };
};

// Survives client navigation, as the platform store does, so reopening the editor paints the last list first.
let lastEditorPages: PageListItem[] | null = null;

/** For tests: start the next editor mount with no cached list. */
export const resetEditorPagesCache = () => {
  lastEditorPages = null;
};

// The editor sidebar's page list, newest first.
export const useEditorPages = (platform: Platform) => {
  const [trpcPages, setTrpcPages] = useState(lastEditorPages);

  const refresh = useCallback(
    async (opts?: { force: boolean }) => {
      // Keeps the previous list when the request fails.
      const results = await trpc.page.list
        .query({ limit: 200, sortBy: '-created' })
        .catch(() => null);
      if (results) {
        lastEditorPages = results as PageListItem[];
        setTrpcPages(lastEditorPages);
      }
    },
    [platform],
  );

  const update = useCallback(
    async (id: string, data: PageRecord) => {
      const updated = await updatePageRecord(platform, id, data);
      // Swap the patched page into the list before the refetch lands.
      if (updated) {
        lastEditorPages =
          lastEditorPages?.map((item) =>
            item._id === id ? (updated as PageListItem) : item,
          ) ?? null;
        setTrpcPages(lastEditorPages);
      }
      return updated;
    },
    [platform],
  );

  return {
    pages: trpcPages,
    refresh,
    update,
  };
};
