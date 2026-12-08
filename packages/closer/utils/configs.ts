import { throwApiError, throwApiErrorWithLegacy404, trpc } from './trpc';

type ListInput = Parameters<typeof trpc.config.list.query>[0];
type CreateInput = Parameters<typeof trpc.config.create.mutate>[0];
type UpdateData = Parameters<typeof trpc.config.update.mutate>[0]['data'];
type ReplaceData = Parameters<typeof trpc.config.replace.mutate>[0]['data'];

// The `{ data: { results } }` shape the platform store reads.
type Body = { data: { results: any } };
const body = (results: unknown): Body => ({ data: { results } });

export const fetchConfigs = async (
  options: Record<string, any>,
): Promise<Body> => {
  const results = await trpc.config.list
    .query({ limit: options.limit, sortBy: options.sort_by } as ListInput)
    .catch(throwApiError);
  return body(results);
};

export const fetchConfig = async (slug: string): Promise<Body> => {
  const results = await trpc.config.get
    .query({ idOrSlug: slug })
    .catch(throwApiErrorWithLegacy404);
  return body(results);
};

export const createConfig = async (
  data: Record<string, unknown>,
): Promise<Body> => {
  const results = await trpc.config.create
    .mutate(data as CreateInput)
    .catch(throwApiError);
  return body(results);
};

export const updateConfig = async (
  slug: string,
  data: Record<string, unknown>,
): Promise<Body> => {
  const results = await trpc.config.update
    .mutate({ idOrSlug: slug, data: data as UpdateData })
    .catch(throwApiErrorWithLegacy404);
  return body(results);
};

export const replaceConfig = async (
  slug: string,
  data: Record<string, unknown>,
): Promise<Body> => {
  const results = await trpc.config.replace
    .mutate({ idOrSlug: slug, data: data as ReplaceData })
    .catch(throwApiErrorWithLegacy404);
  return body(results);
};
