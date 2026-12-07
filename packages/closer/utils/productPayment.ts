import { throwApiError, trpc } from './trpc';

type PayInput = Parameters<typeof trpc.product.pay.mutate>[0];

type ProductPayment = {
  paymentIntent: {
    id: string;
    status: string;
    client_secret: string;
  };
};

// Legacy `POST /products/payment`: the unwrapped `results`.
export const payForProduct = async (
  input: PayInput,
): Promise<ProductPayment> => {
  const payment = await trpc.product.pay.mutate(input).catch(throwApiError);
  return payment as unknown as ProductPayment;
};

// Legacy `POST /products/payment/confirmation`; true once the server answered 200 (tRPC mutations always do).
export const confirmProductPayment = async (
  input: PayInput,
): Promise<boolean> => {
  await trpc.product.confirmPayment.mutate(input).catch(throwApiError);
  return true;
};
