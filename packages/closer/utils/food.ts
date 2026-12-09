import type { FoodOption } from '../types/food';
import { isFeatureEnvEnabled } from './featureRegistry';
import { throwApiError, trpc } from './trpc';

export const isFoodEnabled = (bookingConfig?: { enabled?: unknown } | null) =>
  Boolean(bookingConfig?.enabled) && isFeatureEnvEnabled('booking');

export const fetchFoodOptions = async (params?: {
  limit?: number;
}): Promise<FoodOption[]> => {
  const results = await trpc.food.list.query(params).catch(throwApiError);
  return results as FoodOption[];
};

// EditModel load/save/remove over tRPC.
export const foodEditModelBackend = () => ({
  load: (id: string) =>
    trpc.food.get.query({ idOrSlug: id }).catch(throwApiError),
  save: (payload: any, id?: string) =>
    (id
      ? trpc.food.update.mutate({ idOrSlug: id, data: payload })
      : trpc.food.create.mutate(payload)
    ).catch(throwApiError),
  remove: async (id: string) => {
    await trpc.food.remove.mutate({ id }).catch(throwApiError);
  },
});
