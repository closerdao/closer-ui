import { confirmProductPayment, payForProduct } from '../productPayment';
import { trpc } from '../trpc';

jest.mock('../trpc', () => ({
  ...jest.requireActual('../trpc'),
  trpc: {
    product: {
      pay: { mutate: jest.fn() },
      confirmPayment: { mutate: jest.fn() },
    },
  },
}));

const product = trpc.product as unknown as {
  pay: { mutate: jest.Mock };
  confirmPayment: { mutate: jest.Mock };
};

const input = { productId: 'p1', productType: 'lesson', token: 't' };
const payment = { paymentIntent: { id: 'pi_1', status: 'succeeded' } };

beforeEach(() => jest.clearAllMocks());

describe('on tRPC', () => {
  it('pays and confirms through the procedures', async () => {
    product.pay.mutate.mockResolvedValue(payment);
    product.confirmPayment.mutate.mockResolvedValue({ result: 'ok' });
    await expect(payForProduct(input)).resolves.toBe(payment);
    await confirmProductPayment(input);
    expect(product.pay.mutate).toHaveBeenCalledWith(input);
    expect(product.confirmPayment.mutate).toHaveBeenCalledWith(input);
  });

  it('rethrows a card decline with its text', async () => {
    product.pay.mutate.mockRejectedValue(new Error('Your card was declined.'));
    await expect(payForProduct(input)).rejects.toThrow(
      'Your card was declined.',
    );
  });
});
