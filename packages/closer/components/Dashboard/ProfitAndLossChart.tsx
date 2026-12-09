import { useRouter } from 'next/router';

import { useEffect, useMemo, useState } from 'react';

import dayjs from 'dayjs';
import { useTranslations } from 'next-intl';
import {
  Area,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';

import { DEFAULT_CURRENCY } from '../../constants';
import { ChargeWhere, sumCharges } from '../../utils/charges';
import { formatIsoFiatAmount } from '../../utils/currencyFormat';
import { parseStatResponse } from '../../utils/dashboardStats.helpers';
import { fetchCombinedEntries } from '../../utils/expenseTracking';
import {
  filterCombinedEntriesToExpenseFcToconlineDocuments,
  parseExpenseTrackingCombinedEntriesPayload,
} from '../../utils/expenseTracking.helpers';
import {
  PnlExpenseItem,
  buildPnlSeries,
  toPnlExpenseItems,
} from '../../utils/profitAndLoss.helpers';
import { Heading, Spinner } from '../ui';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '../ui/select';

const FIRST_YEAR = 2020;
const EXPENSE_DOWNLOAD_LIMIT = 5000;
const TOKEN_SALE_TYPES = ['tokenSale', 'fiatTokenSale', 'citizenship'];
const COLORS = { revenue: '#4BA3B8', expenses: '#D98A94', net: '#565E6C' };

// The revenue page's total, minus the part it can only work out from downloaded charges.
const monthRevenue = async (year: number, month: number): Promise<number> => {
  const start = dayjs(new Date(year, month, 1));
  const date = {
    $gte: start.startOf('month').toISOString(),
    $lte: start.endOf('month').toISOString(),
  };
  const hospitality: ChargeWhere = {
    date,
    status: { $ne: 'refunded' },
    type: { $nin: [...TOKEN_SALE_TYPES, 'subscription'] },
  };
  const sums = await Promise.all([
    sumCharges('amount.event.val', hospitality),
    sumCharges('amount.rental.val', hospitality),
    sumCharges('amount.food.val', hospitality),
    sumCharges('amount.utilities.val', hospitality),
    sumCharges('amount.total.val', {
      date,
      type: 'subscription',
      status: { $ne: 'refunded' },
    }),
    sumCharges('amount.total.val', {
      date,
      method: { $in: ['monerium', 'crypto'] },
      status: 'paid',
      type: { $in: TOKEN_SALE_TYPES },
    }),
  ]);
  return sums.reduce((total, res) => total + parseStatResponse(res.data), 0);
};

const yearRevenue = async (year: number, monthCount: number) => {
  const revenue: number[] = [];
  // A quarter per round trip keeps each batched request URL short.
  for (let from = 0; from < monthCount; from += 3) {
    const months = Array.from(
      { length: Math.min(3, monthCount - from) },
      (_, i) => from + i,
    );
    revenue.push(
      ...(await Promise.all(months.map((m) => monthRevenue(year, m)))),
    );
  }
  return revenue;
};

const yearExpenses = async (year: number): Promise<PnlExpenseItem[]> => {
  const payload = await fetchCombinedEntries({
    from: `${year}-01-01`,
    to: `${year}-12-31`,
    page: 1,
    limit: EXPENSE_DOWNLOAD_LIMIT,
    dateBy: 'document',
    toconlineDocumentType: 'FC',
  });
  return toPnlExpenseItems(
    filterCombinedEntriesToExpenseFcToconlineDocuments(
      parseExpenseTrackingCombinedEntriesPayload(payload).entries,
    ),
  );
};

const ProfitAndLossChart = () => {
  const t = useTranslations();
  const { locale } = useRouter();
  const currentYear = new Date().getFullYear();
  const [year, setYear] = useState(currentYear);
  const [cumulative, setCumulative] = useState(true);
  const [revenueByMonth, setRevenueByMonth] = useState<number[]>([]);
  const [expenses, setExpenses] = useState<PnlExpenseItem[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [hasError, setHasError] = useState(false);

  useEffect(() => {
    let isCurrent = true;
    const monthCount = year === currentYear ? new Date().getMonth() + 1 : 12;
    setIsLoading(true);
    setHasError(false);
    Promise.all([yearRevenue(year, monthCount), yearExpenses(year)])
      .then(([revenue, expenseItems]) => {
        if (!isCurrent) return;
        setRevenueByMonth(revenue);
        setExpenses(expenseItems);
      })
      .catch((error) => {
        console.error('Error loading profit and loss:', error);
        if (isCurrent) setHasError(true);
      })
      .finally(() => {
        if (isCurrent) setIsLoading(false);
      });
    return () => {
      isCurrent = false;
    };
  }, [year, currentYear]);

  const series = useMemo(
    () =>
      buildPnlSeries({
        year,
        today: new Date(),
        currency: DEFAULT_CURRENCY,
        revenueByMonth,
        expenses,
        cumulative,
      }),
    [year, revenueByMonth, expenses, cumulative],
  );

  const chartData = series.months.map((row) => ({
    name: new Date(year, row.month, 1).toLocaleDateString(locale, {
      month: 'short',
    }),
    revenue: row.revenue,
    expenses: -row.expenses,
    net: row.net,
  }));

  const formatAxis = (value: number) =>
    new Intl.NumberFormat(locale, {
      style: 'currency',
      currency: DEFAULT_CURRENCY,
      notation: 'compact',
    }).format(value);

  const excluded = Object.entries(series.excluded)
    .map(([currency, amount]) => formatIsoFiatAmount(amount, currency))
    .join(', ');

  const yearOptions = Array.from(
    { length: currentYear - FIRST_YEAR + 1 },
    (_, i) => currentYear - i,
  );

  return (
    <div className="bg-white shadow rounded-lg">
      <div className="px-4 py-5 sm:p-4 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Heading level={3}>{t('dashboard_pnl_title')}</Heading>
          <div className="flex items-center gap-4">
            <label className="flex items-center gap-2 text-sm text-gray-700">
              <input
                type="checkbox"
                checked={cumulative}
                onChange={(event) => setCumulative(event.target.checked)}
              />
              {t('dashboard_pnl_cumulative')}
            </label>
            <Select
              value={String(year)}
              onValueChange={(value) => setYear(Number(value))}
            >
              <SelectTrigger className="w-24 h-8 text-sm">
                <SelectValue placeholder={t('dashboard_intro_select_year')} />
              </SelectTrigger>
              <SelectContent>
                {yearOptions.map((option) => (
                  <SelectItem key={option} value={String(option)}>
                    {option}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        {isLoading ? (
          <div className="h-[300px] flex items-center justify-center">
            <Spinner />
          </div>
        ) : hasError ? (
          <p className="text-sm text-red-600">{t('dashboard_pnl_error')}</p>
        ) : (
          <div className="w-full h-[300px]">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart
                data={chartData}
                margin={{ top: 8, right: 16, left: 16, bottom: 0 }}
              >
                <CartesianGrid vertical={false} />
                <XAxis
                  dataKey="name"
                  tick={{ fontSize: 12 }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fontSize: 12 }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={formatAxis}
                />
                <Tooltip
                  formatter={(value) =>
                    formatIsoFiatAmount(Number(value), DEFAULT_CURRENCY)
                  }
                />
                <Legend />
                <Area
                  type="monotone"
                  dataKey="revenue"
                  name={t('dashboard_pnl_revenue')}
                  stroke={COLORS.revenue}
                  fill={COLORS.revenue}
                  fillOpacity={0.2}
                  isAnimationActive={false}
                />
                <Area
                  type="monotone"
                  dataKey="expenses"
                  name={t('dashboard_pnl_expenses')}
                  stroke={COLORS.expenses}
                  fill={COLORS.expenses}
                  fillOpacity={0.2}
                  isAnimationActive={false}
                />
                <Line
                  type="monotone"
                  dataKey="net"
                  name={t('dashboard_pnl_net')}
                  stroke={COLORS.net}
                  strokeWidth={2}
                  isAnimationActive={false}
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        )}

        {!isLoading && !hasError && (
          <dl className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {[
              {
                label: t('dashboard_pnl_revenue'),
                value: series.totals.revenue,
                className: 'text-green-700',
              },
              {
                label: t('dashboard_pnl_expenses'),
                value: -series.totals.expenses,
                className: 'text-red-700',
              },
              {
                label: t('dashboard_pnl_net'),
                value: series.totals.net,
                className: 'text-gray-900',
              },
            ].map((item) => (
              <div key={item.label} className={item.className}>
                <dt className="text-sm font-medium">{item.label}</dt>
                <dd className="text-lg font-semibold">
                  {formatIsoFiatAmount(item.value, DEFAULT_CURRENCY)}
                </dd>
              </div>
            ))}
          </dl>
        )}

        {!isLoading && !hasError && excluded && (
          <p className="text-xs text-gray-500">
            {t('dashboard_pnl_excluded_currencies', { amounts: excluded })}
          </p>
        )}
      </div>
    </div>
  );
};

export default ProfitAndLossChart;
