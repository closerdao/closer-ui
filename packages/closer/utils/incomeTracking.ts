import { throwApiError, trpc } from './trpc';

type IncomeEntriesInput = NonNullable<
  Parameters<typeof trpc.incomeTracking.entries.query>[0]
>;
type ExpenseInput = Parameters<typeof trpc.toconline.createExpense.mutate>[0];

export const fetchIncomeEntries = async (
  input: IncomeEntriesInput,
): Promise<unknown> => {
  return trpc.incomeTracking.entries.query(input).catch(throwApiError);
};

export const fetchSubscriptionPayments = async (range: {
  start?: Date;
  end?: Date;
}) => {
  return (
    trpc.stripeData.subscriptionPayments
      // Dates go out as ISO strings.
      .query(JSON.parse(JSON.stringify(range)))
      .catch(throwApiError)
  );
};

export const createToconlineExpense = async (
  expenseData: ExpenseInput['expenseData'],
): Promise<void> => {
  await trpc.toconline.createExpense
    .mutate({ expenseData })
    .catch(throwApiError);
};
