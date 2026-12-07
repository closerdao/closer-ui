import { useRouter } from 'next/router';

import { act, renderHook } from '@testing-library/react';

import { trpc } from '../../utils/trpc';
import { useSalePaidRedirect } from '../useSalePaidRedirect';

jest.mock('../../utils/trpc', () => ({
  ...jest.requireActual('../../utils/trpc'),
  trpc: { sale: { list: { query: jest.fn() } } },
}));

const listSales = trpc.sale.list.query as unknown as jest.Mock;

const replace = jest.fn();

beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(useRouter).mockReturnValue({
    query: { saleId: 'sale-1' },
    isReady: true,
    replace,
  } as unknown as ReturnType<typeof useRouter>);
});

it.each(['paid', 'completed'])(
  'redirects a %s sale to its summary using fresh sale data',
  async (status) => {
    listSales.mockResolvedValue([{ _id: 'sale-1', status }]);

    await act(async () => {
      renderHook(() => useSalePaidRedirect());
    });

    expect(replace).toHaveBeenCalledWith('/sale/sale-1');
    expect(listSales).toHaveBeenCalledWith(
      { id: 'sale-1', limit: 1 },
      { signal: undefined },
    );
  },
);

it('keeps a pending sale in checkout', async () => {
  listSales.mockResolvedValue([{ _id: 'sale-1', status: 'pending-payment' }]);

  await act(async () => {
    renderHook(() => useSalePaidRedirect());
  });

  expect(replace).not.toHaveBeenCalled();
});
