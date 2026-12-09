import dayjs from 'dayjs';

import { ExpenseTrackingCombinedEntry } from '../types/expense';
import { getExpenseDocumentDate } from './expenseTracking.helpers';

export type PnlExpenseItem = {
  date: string | undefined;
  amount: number;
  currency: string;
};

export type PnlMonth = {
  month: number;
  revenue: number;
  expenses: number;
  net: number;
};

export type PnlSeries = {
  months: PnlMonth[];
  totals: Omit<PnlMonth, 'month'>;
  // Expenses left out because they are not in the chart's currency, summed per currency.
  excluded: Record<string, number>;
};

const toNumber = (value: unknown): number => {
  const n = typeof value === 'number' ? value : parseFloat(String(value ?? ''));
  return Number.isFinite(n) ? n : 0;
};

export const toPnlExpenseItems = (
  entries: ExpenseTrackingCombinedEntry[],
): PnlExpenseItem[] =>
  entries.map((entry) =>
    entry.kind === 'charge'
      ? {
          date: getExpenseDocumentDate(entry.charge, entry.toconline),
          amount: toNumber(entry.charge.amount?.total?.val),
          currency: entry.charge.amount?.total?.cur || 'EUR',
        }
      : {
          date: entry.document.date,
          amount: toNumber(
            entry.document.gross_total ?? entry.document.pending_total,
          ),
          currency: entry.document.currency_iso_code || 'EUR',
        },
  );

export const buildPnlSeries = ({
  year,
  today,
  currency,
  revenueByMonth,
  expenses,
  cumulative,
}: {
  year: number;
  today: Date;
  currency: string;
  revenueByMonth: number[];
  expenses: PnlExpenseItem[];
  cumulative: boolean;
}): PnlSeries => {
  const monthCount =
    year < today.getFullYear()
      ? 12
      : year === today.getFullYear()
        ? today.getMonth() + 1
        : 0;
  const expensesByMonth: number[] = Array(12).fill(0);
  const excluded: Record<string, number> = {};

  for (const item of expenses) {
    const date = item.date ? dayjs(item.date) : null;
    if (
      !date?.isValid() ||
      date.year() !== year ||
      date.month() >= monthCount
    ) {
      continue;
    }
    const itemCurrency = item.currency.toUpperCase();
    if (itemCurrency !== currency.toUpperCase()) {
      excluded[itemCurrency] = (excluded[itemCurrency] ?? 0) + item.amount;
      continue;
    }
    expensesByMonth[date.month()] += item.amount;
  }

  const totals = { revenue: 0, expenses: 0, net: 0 };
  const months = Array.from({ length: monthCount }, (_, month) => {
    const revenue = toNumber(revenueByMonth[month]);
    const monthExpenses = expensesByMonth[month];
    totals.revenue += revenue;
    totals.expenses += monthExpenses;
    totals.net = totals.revenue - totals.expenses;
    return cumulative
      ? { month, ...totals }
      : {
          month,
          revenue,
          expenses: monthExpenses,
          net: revenue - monthExpenses,
        };
  });

  return { months, totals, excluded };
};
