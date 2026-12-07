import { throwApiError, trpc } from './trpc';

export const fetchStripeConnectStatus = async (): Promise<unknown> => {
  return trpc.stripeConnect.status.query().catch(throwApiError);
};

export const setDefaultStripeAccount = async (id: string): Promise<unknown> => {
  return trpc.stripeConnect.setDefault.mutate({ id }).catch(throwApiError);
};

export const renameStripeAccount = async (
  id: string,
  label: string,
): Promise<unknown> => {
  return trpc.stripeConnect.update.mutate({ id, label }).catch(throwApiError);
};

export type StripeConnectCompleteResult = {
  connectedAccountId?: unknown;
  webhookId?: unknown;
  connectStatus?: string;
  name?: unknown;
};

export const completeStripeConnect = async (
  code: string,
  redirectUri: string,
): Promise<StripeConnectCompleteResult | undefined> => {
  return trpc.stripeConnect.complete
    .mutate({ code, redirectUri })
    .catch(throwApiError);
};

export const disconnectStripeAccount = async (id: string): Promise<unknown> => {
  return trpc.stripeConnect.remove.mutate({ id }).catch(throwApiError);
};
