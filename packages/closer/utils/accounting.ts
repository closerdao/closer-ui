import { throwApiError, trpc } from './trpc';

// Mails the year's token transaction CSVs.
export const requestTokenTransactions = async (year: string) => {
  return trpc.accounting.requestTokenTransactions
    .mutate({ year })
    .catch(throwApiError);
};
