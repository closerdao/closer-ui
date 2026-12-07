import { trpcMock } from '../../test/trpcMock';
import { waitForTokenSalePaidStatus } from '../tokenSale.helpers';

jest.mock('../trpc', () => require('../../test/trpcMock').mockTrpcModule());

const listSales = trpcMock.sale.list.query;

beforeEach(() => jest.clearAllMocks());

it.each(['paid', 'completed'])(
  'stops polling immediately when a purchase is %s',
  async (status) => {
    const sale = { _id: 'sale-1', status };
    listSales.mockResolvedValue([sale]);
    expect(
      await waitForTokenSalePaidStatus('sale-1', {
        maxAttempts: 3,
        intervalMs: 0,
      }),
    ).toEqual(sale);
    expect(listSales).toHaveBeenCalledTimes(1);
    expect(listSales).toHaveBeenCalledWith(
      { id: sale._id, limit: 1 },
      { signal: undefined },
    );
  },
);

it('continues polling an unconfirmed payment until it is completed', async () => {
  listSales
    .mockResolvedValueOnce([{ _id: 'sale-2', status: 'pending-payment' }])
    .mockResolvedValue([{ _id: 'sale-2', status: 'completed' }]);
  expect(
    await waitForTokenSalePaidStatus('sale-2', {
      maxAttempts: 3,
      intervalMs: 0,
    }),
  ).toMatchObject({ status: 'completed' });
  expect(listSales).toHaveBeenCalledTimes(2);
});
