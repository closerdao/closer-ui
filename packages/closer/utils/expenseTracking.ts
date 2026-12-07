import { throwApiError, trpc } from './trpc';

type CombinedEntriesInput = Parameters<
  typeof trpc.expenseTracking.entries.query
>[0];

// `forceRefresh` busted the axios GET cache; tRPC has none, so it is ignored.
export const fetchCombinedEntries = async (
  input: CombinedEntriesInput,
  forceRefresh = false,
): Promise<unknown> => {
  return trpc.expenseTracking.entries.query(input).catch(throwApiError);
};

type DocumentsZipInput = Parameters<
  typeof trpc.expenseTracking.documentsZipToken.mutate
>[0];

// The zip token, with the download route of the API that issued it.
export const requestDocumentsZip = async (
  input: DocumentsZipInput,
): Promise<{ token: string; action: string }> => {
  const path = '/expense-tracking/documents-zip';
  const { token } = await trpc.expenseTracking.documentsZipToken
    .mutate(input)
    .catch(throwApiError);
  // The tRPC server answers the download as plain HTTP on the origin that serves `/trpc`.
  const origin = (process.env.NEXT_PUBLIC_TRPC_URL ?? '').replace(
    /\/trpc\/?$/,
    '',
  );
  return { token, action: `${origin}${path}` };
};
