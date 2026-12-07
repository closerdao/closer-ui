import { SubscriptionPlansSyncRequest } from '../types/subscriptions';
import { throwApiError, trpc } from './trpc';

export const fetchIntroEligibility = async (): Promise<boolean> => {
  const { eligibleForIntro } = await trpc.subscription.introEligibility
    .query()
    .catch(throwApiError);
  return eligibleForIntro;
};

// Wrapped as `{ results: { subscription } }`, the body callers read.
export const postCancelSubscription = async (atPeriodEnd: boolean) => {
  const results = await trpc.subscription.cancel
    .mutate({ atPeriodEnd })
    .catch(throwApiError);
  return { results };
};

type CreateSubscriptionInput = Parameters<
  typeof trpc.subscription.create.mutate
>[0];
type ValidateSubscriptionInput = Parameters<
  typeof trpc.subscription.validate.mutate
>[0];
type ValidateSubscriptionResult = Awaited<
  ReturnType<typeof trpc.subscription.validate.mutate>
>;

export const postSubscription = async (input: CreateSubscriptionInput) => {
  return trpc.subscription.create.mutate(input).catch(throwApiError);
};

export const postSubscriptionValidation = async (
  input: ValidateSubscriptionInput,
): Promise<ValidateSubscriptionResult> => {
  return trpc.subscription.validate.mutate(input).catch(throwApiError);
};

// Wrapped as `{ results }`, the body callers read.
export const postChangeSubscription = async (priceId: string) => {
  const results = await trpc.subscription.change
    .mutate({ priceId })
    .catch(throwApiError);
  return { results };
};

// Wrapped as `{ results }`, the body callers read.
export const postResumeSubscription = async () => {
  const results = await trpc.subscription.resume
    .mutate({})
    .catch(throwApiError);
  return { results };
};

export const fetchCustomerPortalUrl = async (): Promise<string> => {
  const { sessionUrl } = await trpc.subscription.customerPortal
    .query()
    .catch(throwApiError);
  return sessionUrl;
};

export const postSubscriptionPlansSync = async (
  payload: SubscriptionPlansSyncRequest,
): Promise<unknown> => {
  return trpc.subscription.syncPlans
    .mutate({ ...payload })
    .catch(throwApiError);
};
