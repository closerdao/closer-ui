import { throwApiError, trpc } from './trpc';

type PayInput = Parameters<typeof trpc.product.pay.mutate>[0];

type ProductPayment = {
  paymentIntent: {
    id: string;
    status: string;
    client_secret: string;
  };
};

export const payForProduct = async (
  input: PayInput,
): Promise<ProductPayment> => {
  const payment = await trpc.product.pay.mutate(input).catch(throwApiError);
  return payment as unknown as ProductPayment;
};

// Always true when it resolves; a failed confirmation rejects.
export const confirmProductPayment = async (
  input: PayInput,
): Promise<boolean> => {
  await trpc.product.confirmPayment.mutate(input).catch(throwApiError);
  return true;
};
