import { SubscriptionPlansSyncRequest } from '../types/subscriptions';
import { throwApiError, trpc } from './trpc';

// Legacy `GET /subscription/intro-eligibility`.
export const fetchIntroEligibility = async (): Promise<boolean> => {
  const { eligibleForIntro } = await trpc.subscription.introEligibility
    .query()
    .catch(throwApiError);
  return eligibleForIntro;
};

// Legacy `POST /stripe/cancel-subscription`; resolves to the legacy body `{ results: { subscription } }`.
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

// Legacy `POST /subscription`; resolves to its `results`.
export const postSubscription = async (input: CreateSubscriptionInput) => {
  return trpc.subscription.create.mutate(input).catch(throwApiError);
};

// Legacy `POST /subscription/validation`; resolves to its `results`.
export const postSubscriptionValidation = async (
  input: ValidateSubscriptionInput,
): Promise<ValidateSubscriptionResult> => {
  return trpc.subscription.validate.mutate(input).catch(throwApiError);
};

// Legacy `POST /stripe/change-subscription`; resolves to the legacy body `{ results }`.
export const postChangeSubscription = async (priceId: string) => {
  const results = await trpc.subscription.change
    .mutate({ priceId })
    .catch(throwApiError);
  return { results };
};

// Legacy `POST /stripe/resume-subscription`; resolves to the legacy body `{ results }`.
export const postResumeSubscription = async () => {
  const results = await trpc.subscription.resume
    .mutate({})
    .catch(throwApiError);
  return { results };
};

// Legacy `GET /stripe/create-customer-portal`; the API ignores the email and uses the session's.
export const fetchCustomerPortalUrl = async (
  email: string,
): Promise<string> => {
  const { sessionUrl } = await trpc.subscription.customerPortal
    .query()
    .catch(throwApiError);
  return sessionUrl;
};

// Legacy `POST /stripe/subscription-plans/sync`; resolves to the response body.
export const postSubscriptionPlansSync = async (
  payload: SubscriptionPlansSyncRequest,
): Promise<unknown> => {
  return trpc.subscription.syncPlans
    .mutate({ ...payload })
    .catch(throwApiError);
};
