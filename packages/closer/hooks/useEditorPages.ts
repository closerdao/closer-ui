import { useCallback, useState } from 'react';

import { updatePageRecord } from '../utils/pages';
import type { PageListItem } from '../utils/standardPages';
import { trpc } from '../utils/trpc';

type PageRecord = Record<string, unknown>;

// Survives client navigation, as the platform store does, so reopening the editor paints the last list first.
let lastEditorPages: PageListItem[] | null = null;

/** For tests: start the next editor mount with no cached list. */
export const resetEditorPagesCache = () => {
  lastEditorPages = null;
};

// The editor sidebar's page list, newest first.
export const useEditorPages = () => {
  const [trpcPages, setTrpcPages] = useState(lastEditorPages);

  const refresh = useCallback(async () => {
    // Keeps the previous list when the request fails.
    const results = await trpc.page.list
      .query({ limit: 200, sortBy: '-created' })
      .catch(() => null);
    if (results) {
      lastEditorPages = results as PageListItem[];
      setTrpcPages(lastEditorPages);
    }
  }, []);

  const update = useCallback(async (id: string, data: PageRecord) => {
    const updated = await updatePageRecord(id, data);
    // Swap the patched page into the list before the refetch lands.
    if (updated) {
      lastEditorPages =
        lastEditorPages?.map((item) =>
          item._id === id ? (updated as PageListItem) : item,
        ) ?? null;
      setTrpcPages(lastEditorPages);
    }
    return updated;
  }, []);

  return {
    pages: trpcPages,
    refresh,
    update,
  };
};
