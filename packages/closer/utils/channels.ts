import type { Channel } from '../types/channel';
import { throwApiError, throwApiErrorWithLegacy404, trpc } from './trpc';

type CreateInput = Parameters<typeof trpc.channel.create.mutate>[0];
type UpdateInput = Parameters<typeof trpc.channel.update.mutate>[0]['data'];

// `{}` stands for a channel the caller cannot read.
export const fetchChannels = async (params: {
  limit: number;
  sort_by: string;
}): Promise<Channel[]> => {
  const results = await trpc.channel.list
    .query({ limit: params.limit, sortBy: params.sort_by })
    .catch(throwApiError);
  return results as Channel[];
};

export const fetchChannelsByIds = async (ids: string[]): Promise<Channel[]> => {
  const results = await trpc.channel.byIds.query({ ids }).catch(throwApiError);
  return results as Channel[];
};

// A missing or unreadable channel rejects with legacy's 404.
export const fetchChannel = async (idOrSlug: string): Promise<Channel> => {
  const result = await trpc.channel.get
    .query({ idOrSlug })
    .catch(throwApiErrorWithLegacy404);
  return result as Channel;
};

export const updateChannel = async (
  id: string,
  data: UpdateInput,
): Promise<void> => {
  await trpc.channel.update.mutate({ id, data }).catch(throwApiError);
};

// Callers match on the returned message.
export const subscribeToChannel = async (
  id: string,
): Promise<{ message: string }> => {
  return trpc.channel.subscribe.mutate({ id }).catch(throwApiError);
};

// EditModel load/save/remove over tRPC.
export const channelEditModelBackend = () => ({
  load: (id: string) =>
    trpc.channel.get.query({ idOrSlug: id }).catch(throwApiError),
  save: (payload: any, id?: string) =>
    (id
      ? trpc.channel.update.mutate({ id, data: payload as UpdateInput })
      : trpc.channel.create.mutate(payload as CreateInput)
    ).catch(throwApiError),
  remove: async (id: string) => {
    await trpc.channel.remove.mutate({ id }).catch(throwApiError);
  },
});
