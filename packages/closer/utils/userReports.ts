import { throwApiError, trpc } from './trpc';

export type UserReport = { reason: string; unsafe: boolean };

// Whether the signed-in member has reported this user.
export const fetchIsReported = async (userId: string): Promise<boolean> => {
  const result = await trpc.userReport.mine
    .query({ userId })
    .catch(throwApiError);
  return Boolean(result?.reported);
};

export const createUserReport = async (
  userId: string,
  report: UserReport,
): Promise<void> => {
  await trpc.userReport.create
    .mutate({ userId, ...report })
    .catch(throwApiError);
};

export const withdrawReport = async (userId: string): Promise<void> => {
  await trpc.userReport.withdraw.mutate({ userId }).catch(throwApiError);
};
