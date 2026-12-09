import { screen } from '@testing-library/react';

import { renderWithNextIntl } from '../../test/utils';
import { sumCharges } from '../../utils/charges';
import { formatIsoFiatAmount } from '../../utils/currencyFormat';
import { fetchCombinedEntries } from '../../utils/expenseTracking';
import ProfitAndLossChart from './ProfitAndLossChart';

jest.mock('../../utils/charges', () => ({ sumCharges: jest.fn() }));
jest.mock('../../utils/expenseTracking', () => ({
  fetchCombinedEntries: jest.fn(),
}));

global.ResizeObserver = class {
  observe() {}
  unobserve() {}
  disconnect() {}
};

const year = new Date().getFullYear();
const expense = (id: string, val: number, cur: string) => ({
  kind: 'charge',
  charge: {
    _id: id,
    date: `${year}-01-10T12:00:00.000Z`,
    amount: { total: { val, cur } },
  },
  toconline: { status: 'none' },
});

describe('ProfitAndLossChart', () => {
  it('totals revenue and expenses for the year and notes other currencies', async () => {
    (sumCharges as jest.Mock).mockResolvedValue({ data: { results: 10 } });
    (fetchCombinedEntries as jest.Mock).mockResolvedValue({
      entries: [expense('a', 40, 'eur'), expense('b', 7, 'usd')],
      total: 2,
    });
    // Six sums per month, each answering 10.
    const revenue = 60 * (new Date().getMonth() + 1);

    renderWithNextIntl(<ProfitAndLossChart />);

    expect(
      await screen.findByText(formatIsoFiatAmount(revenue, 'EUR')),
    ).toBeInTheDocument();
    expect(
      screen.getByText(formatIsoFiatAmount(-40, 'EUR')),
    ).toBeInTheDocument();
    expect(
      screen.getByText(formatIsoFiatAmount(revenue - 40, 'EUR')),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        `Expenses in other currencies are not included: ${formatIsoFiatAmount(7, 'USD')}`,
      ),
    ).toBeInTheDocument();
    expect(fetchCombinedEntries).toHaveBeenCalledWith(
      expect.objectContaining({ from: `${year}-01-01`, to: `${year}-12-31` }),
    );
  });

  it('says so when the figures cannot load', async () => {
    (sumCharges as jest.Mock).mockRejectedValue(new Error('down'));
    (fetchCombinedEntries as jest.Mock).mockResolvedValue({ entries: [] });
    jest.spyOn(console, 'error').mockImplementation(() => {});

    renderWithNextIntl(<ProfitAndLossChart />);

    expect(
      await screen.findByText(
        'Could not load profit and loss. Please try again.',
      ),
    ).toBeInTheDocument();
  });
});
