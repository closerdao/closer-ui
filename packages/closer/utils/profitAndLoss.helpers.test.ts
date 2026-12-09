import { ExpenseTrackingCombinedEntry } from '../types/expense';
import {
  PnlExpenseItem,
  buildPnlSeries,
  toPnlExpenseItems,
} from './profitAndLoss.helpers';

const TODAY = new Date(2026, 2, 15);
const eur = (date: string, amount: number): PnlExpenseItem => ({
  date,
  amount,
  currency: 'EUR',
});

describe('buildPnlSeries', () => {
  it.each([
    {
      name: 'buckets expenses by month and nets them against revenue',
      input: {
        year: 2026,
        revenueByMonth: [100, 200, 300],
        expenses: [eur('2026-01-10', 40), eur('2026-01-31', 10)],
        cumulative: false,
      },
      months: [
        { month: 0, revenue: 100, expenses: 50, net: 50 },
        { month: 1, revenue: 200, expenses: 0, net: 200 },
        { month: 2, revenue: 300, expenses: 0, net: 300 },
      ],
      totals: { revenue: 600, expenses: 50, net: 550 },
      excluded: {},
    },
    {
      name: 'runs totals forward when cumulative',
      input: {
        year: 2026,
        revenueByMonth: [100, 0, 50],
        expenses: [eur('2026-02-01', 80), eur('2026-03-01', 20)],
        cumulative: true,
      },
      months: [
        { month: 0, revenue: 100, expenses: 0, net: 100 },
        { month: 1, revenue: 100, expenses: 80, net: 20 },
        { month: 2, revenue: 150, expenses: 100, net: 50 },
      ],
      totals: { revenue: 150, expenses: 100, net: 50 },
      excluded: {},
    },
    {
      name: 'fills empty months with zero and stops at the current month',
      input: {
        year: 2026,
        revenueByMonth: [],
        expenses: [eur('2026-07-01', 99)],
        cumulative: false,
      },
      months: [0, 1, 2].map((month) => ({
        month,
        revenue: 0,
        expenses: 0,
        net: 0,
      })),
      totals: { revenue: 0, expenses: 0, net: 0 },
      excluded: {},
    },
    {
      name: 'leaves other currencies out and reports them per currency',
      input: {
        year: 2026,
        revenueByMonth: [10],
        expenses: [
          eur('2026-01-05', 5),
          { date: '2026-01-06', amount: 7, currency: 'usd' },
          { date: '2026-02-06', amount: 3, currency: 'USD' },
          { date: '2026-01-07', amount: 2, currency: 'eur' },
        ],
        cumulative: false,
      },
      months: [
        { month: 0, revenue: 10, expenses: 7, net: 3 },
        { month: 1, revenue: 0, expenses: 0, net: 0 },
        { month: 2, revenue: 0, expenses: 0, net: 0 },
      ],
      totals: { revenue: 10, expenses: 7, net: 3 },
      excluded: { USD: 10 },
    },
    {
      name: 'skips undated and other-year expenses',
      input: {
        year: 2026,
        revenueByMonth: [0],
        expenses: [
          eur('2025-12-31', 1),
          { date: undefined, amount: 4, currency: 'EUR' },
          eur('not a date', 6),
        ],
        cumulative: false,
      },
      months: [0, 1, 2].map((month) => ({
        month,
        revenue: 0,
        expenses: 0,
        net: 0,
      })),
      totals: { revenue: 0, expenses: 0, net: 0 },
      excluded: {},
    },
    {
      name: 'shows all twelve months of a past year',
      input: {
        year: 2025,
        revenueByMonth: [],
        expenses: [eur('2025-12-20', 12)],
        cumulative: false,
      },
      monthCount: 12,
      lastMonth: { month: 11, revenue: 0, expenses: 12, net: -12 },
      totals: { revenue: 0, expenses: 12, net: -12 },
      excluded: {},
    },
  ])('$name', ({ input, months, monthCount, lastMonth, totals, excluded }) => {
    const series = buildPnlSeries({ ...input, today: TODAY, currency: 'EUR' });
    if (months) expect(series.months).toEqual(months);
    if (monthCount) expect(series.months).toHaveLength(monthCount);
    if (lastMonth) expect(series.months.at(-1)).toEqual(lastMonth);
    expect(series.totals).toEqual(totals);
    expect(series.excluded).toEqual(excluded);
  });

  it('shows no months for a future year', () => {
    const series = buildPnlSeries({
      year: 2027,
      today: TODAY,
      currency: 'EUR',
      revenueByMonth: [1],
      expenses: [eur('2027-01-01', 1)],
      cumulative: false,
    });
    expect(series.months).toEqual([]);
  });
});

describe('toPnlExpenseItems', () => {
  it.each<[string, ExpenseTrackingCombinedEntry, PnlExpenseItem]>([
    [
      'a charge dated by its linked receipt',
      {
        kind: 'charge',
        charge: {
          _id: 'c1',
          date: '2026-03-02T10:00:00.000Z',
          amount: { total: { val: 12.5, cur: 'eur' } },
        },
        toconline: {
          status: 'linked',
          document: { id: 1, date: '2026-02-27' },
        },
      },
      { date: '2026-02-27', amount: 12.5, currency: 'eur' },
    ],
    [
      'a charge with no amount or currency',
      {
        kind: 'charge',
        charge: { _id: 'c2', date: '2026-03-02' },
        toconline: { status: 'none' },
      },
      { date: '2026-03-02', amount: 0, currency: 'EUR' },
    ],
    [
      'an unlinked receipt, by gross total',
      {
        kind: 'toconline_orphan',
        document: {
          id: 2,
          date: '2026-01-15',
          gross_total: 30,
          pending_total: 10,
          currency_iso_code: 'USD',
        },
      },
      { date: '2026-01-15', amount: 30, currency: 'USD' },
    ],
    [
      'an unlinked receipt with only a pending total',
      {
        kind: 'toconline_orphan',
        document: { id: 3, date: '2026-01-16', pending_total: 10 },
      },
      { date: '2026-01-16', amount: 10, currency: 'EUR' },
    ],
  ])('reads %s', (_name, entry, expected) => {
    expect(toPnlExpenseItems([entry])).toEqual([expected]);
  });
});
