import { trpcMock } from '../../test/trpcMock';
import { clearTokens, setTokens } from '../authStorage';
import { fetchFundraisingBreakdown } from '../fundraising.helpers';

jest.mock('../trpc', () => require('../../test/trpcMock').mockTrpcModule());

const { sale, charge } = trpcMock;

describe('fetchFundraisingBreakdown', () => {
  beforeEach(() => {
    clearTokens();
    charge.sum.query.mockResolvedValue(0);
    charge.count.query.mockResolvedValue(0);
    sale.count.query.mockResolvedValue(0);
    sale.sum.query.mockResolvedValue(0);
    sale.list.query.mockResolvedValue([{ total_price: 40 }]);
  });

  it('never lists sales for a visitor without a session', async () => {
    const { donationTotal } = await fetchFundraisingBreakdown();

    expect(sale.sum.query).toHaveBeenCalledTimes(4);
    expect(sale.list.query).not.toHaveBeenCalled();
    expect(donationTotal).toBe(0);
  });

  it('keeps the other totals when the browser blocks storage', async () => {
    charge.sum.query.mockResolvedValue({ results: 25 });
    const getItem = jest
      .spyOn(Storage.prototype, 'getItem')
      .mockImplementation(() => {
        throw new Error('Access is denied');
      });

    await expect(fetchFundraisingBreakdown()).resolves.toMatchObject({
      donationTotal: expect.any(Number),
    });
    expect(sale.list.query).not.toHaveBeenCalled();
    getItem.mockRestore();
  });

  it('still adds up the listed sales with a session when the sums are zero', async () => {
    setTokens('access', 'refresh');

    const { donationTotal } = await fetchFundraisingBreakdown();

    expect(donationTotal).toBe(40);
  });

  it('tries nothing further for a category when its sum fails', async () => {
    setTokens('access', 'refresh');
    sale.sum.query.mockRejectedValue(new Error('Network Error'));

    await fetchFundraisingBreakdown();

    expect(sale.sum.query).toHaveBeenCalledTimes(2);
    expect(sale.list.query).not.toHaveBeenCalled();
  });
});
