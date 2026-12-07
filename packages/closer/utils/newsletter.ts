import { applyInteractionIsHumanFromResponse } from './interactionSession';
import { throwApiError, trpc } from './trpc';

type SubscribeInput = Parameters<typeof trpc.newsletter.subscribe.mutate>[0];

// Legacy `POST /subscribe`; a form's `screenname` goes through as to legacy, which ignored it, and the API strips it.
export const subscribe = async (
  input: SubscribeInput & { screenname?: string },
): Promise<{ status: string; isHuman?: true }> => {
  const result = await trpc.newsletter.subscribe
    .mutate(input)
    .catch(throwApiError);
  // tRPC responses bypass the axios interceptor that applies `isHuman`.
  applyInteractionIsHumanFromResponse(result);
  return result;
};
