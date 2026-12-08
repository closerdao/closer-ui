import { applyInteractionIsHumanFromResponse } from './interactionSession';
import { throwApiError, trpc } from './trpc';

type SubscribeInput = Parameters<typeof trpc.newsletter.subscribe.mutate>[0];

// A form's `screenname` is sent along; the API strips it.
export const subscribe = async (
  input: SubscribeInput & { screenname?: string },
): Promise<{ status: string; isHuman?: true }> => {
  const result = await trpc.newsletter.subscribe
    .mutate(input)
    .catch(throwApiError);
  applyInteractionIsHumanFromResponse(result);
  return result;
};
