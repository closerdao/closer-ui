import { CHARGE_PAGE_SIZE, fetchAllCharges } from './chargePages';
import { trpc } from './trpc';

jest.mock('./trpc', () => ({
  ...jest.requireActual('./trpc'),
  trpc: { charge: { list: { query: jest.fn() } } },
}));

const mockedList = (trpc.charge as unknown as { list: { query: jest.Mock } })
  .list.query;
const rows = (n: number, from = 0) =>
  Array.from({ length: n }, (_, i) => ({ _id: `c${from + i}` }));

describe('fetchAllCharges', () => {
  beforeEach(() => mockedList.mockReset());

  it('reads page after page until one comes back short', async () => {
    mockedList
      .mockResolvedValueOnce(rows(CHARGE_PAGE_SIZE))
      .mockResolvedValueOnce(rows(CHARGE_PAGE_SIZE, CHARGE_PAGE_SIZE))
      .mockResolvedValueOnce(rows(5, 600));

    const all = await fetchAllCharges({ method: 'cash' });

    expect(all).toHaveLength(2 * CHARGE_PAGE_SIZE + 5);
    expect(mockedList).toHaveBeenCalledTimes(3);
    expect(mockedList.mock.calls[2][0]).toMatchObject({
      methods: ['cash'],
      limit: CHARGE_PAGE_SIZE,
      page: 3,
    });
  });

  it('stops after one request when the first page is short', async () => {
    mockedList.mockResolvedValueOnce(rows(2));

    expect(await fetchAllCharges({})).toHaveLength(2);
    expect(mockedList).toHaveBeenCalledTimes(1);
  });
});
