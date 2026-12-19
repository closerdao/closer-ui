import { TRPCClientError } from '@trpc/client';

import type { MetricsTokenSaleRow } from '../types/metricsDashboard';
import { type StatQuery, fetchStatValue } from './dashboardStats.helpers';
import { throwApiError, trpc } from './trpc';

type Platform = Record<string, any>;

type MetricWhere = {
  event?: string | { $in: string[] };
  value?: string;
  $or?: { category: string; value?: string; event?: string }[];
  created?: { $gte?: Date | string; $lte?: Date | string };
};

// The `where` a performance builder, TokenSalesFunnel or the affiliate page sends to `/count/metric` and `/metric`.
export type MetricQuery = { where: MetricWhere; limit?: number };

// An invalid date used to become the epoch, so a half-typed custom range queried 1970 and showed zeros.
const iso = (date: Date | string) => {
  const parsed = new Date(date);
  if (Number.isNaN(parsed.getTime())) {
    throw new Error(`Invalid date in metric range: ${String(date)}`);
  }
  return parsed.toISOString();
};

// The tRPC filter that matches what closer-api built from `where`.
export const toMetricFilterInput = (where: MetricWhere) => ({
  ...(where.event !== undefined && {
    events: typeof where.event === 'string' ? [where.event] : where.event.$in,
  }),
  ...(where.value !== undefined && { value: where.value }),
  ...(where.$or && { categoryValuePairs: where.$or }),
  ...(where.created?.$gte && { createdAfter: iso(where.created.$gte) }),
  ...(where.created?.$lte && { createdBefore: iso(where.created.$lte) }),
});

// Legacy answered 401 to signed-out and to roles without access alike; the page shows one state for both.
const throwDashboardError = (error: unknown): never => {
  const code = error instanceof TRPCClientError ? error.data?.code : undefined;
  if (code === 'UNAUTHORIZED' || code === 'FORBIDDEN') {
    throw Object.assign(new Error((error as Error).message), {
      response: { status: 401, data: { error: (error as Error).message } },
    });
  }
  return throwApiError(error);
};

// Every token-sale metric as `{value, created}`.
export const fetchTokenSales = async (): Promise<MetricsTokenSaleRow[]> => {
  const rows = await trpc.metricDashboard.tokenSales
    .query()
    .catch(throwDashboardError);
  return rows as MetricsTokenSaleRow[];
};

export type MetricsDashboardQuery = {
  start: string;
  end: string;
  // Legacy's comma-joined list; none means every dashboard category.
  categories?: string;
  limit: number;
};

// The `/dashboard/metrics` page's twelve reads, each settled on its own with the legacy body's `results`.
export const fetchMetricsDashboard = ({
  start,
  end,
  categories,
  limit,
}: MetricsDashboardQuery): Promise<PromiseSettledResult<unknown>[]> => {
  const scoped = {
    start,
    end,
    ...(categories && { categories: categories.split(',') }),
  };
  const range = { start, end };
  const dashboard = trpc.metricDashboard;
  return Promise.allSettled(
    [
      dashboard.kpi.query(scoped),
      dashboard.byCategory.query(scoped),
      dashboard.dailyTrends.query(scoped),
      dashboard.tokenFunnel.query(range),
      dashboard.bookingFunnel.query(range),
      dashboard.subscriptionsFunnel.query(range),
      dashboard.citizenshipFunnel.query(range),
      dashboard.coHousingFunnel.query(range),
      dashboard.signupFunnel.query(range),
      dashboard.fundraiserFunnel.query(range),
      dashboard.navigationTop.query({ start, end, limit }),
      dashboard.tokenSales.query(),
    ].map((read: Promise<unknown>) => read.catch(throwDashboardError)),
  );
};

// The metric count into the store, where `findCount` reads it; a failed count leaves the store as it was.
export const loadMetricCount = async (
  platform: Platform,
  filter: MetricQuery,
): Promise<void> => {
  const count = await trpc.metricDashboard.count
    .query(toMetricFilterInput(filter.where))
    .catch(() => null);
  if (count !== null) platform.metric.setCount(filter, count);
};

// TokenSalesFunnel's basket total: the server's sum, stored under the filter.
export const loadMetricPoints = async (
  platform: Platform,
  filter: MetricQuery,
): Promise<void> => {
  const total = await trpc.metricDashboard.sumPoints
    .query(toMetricFilterInput(filter.where))
    .catch(() => null);
  if (total !== null) platform.metric.setSum(filter, total);
};

export const findMetricPoints = (
  platform: Platform,
  filter: MetricQuery,
): number => platform.metric.findSum(filter) || 0;

// Dashboard stats: the tokens tile is the server's `tokenSaleTotal` over tRPC; `fetchStatValue` routes the rest.
export const fetchDashboardStat = async (query: StatQuery): Promise<number> => {
  if (query.kind !== 'metricSum') {
    return fetchStatValue(query);
  }
  const { created } = query.where as MetricWhere;
  // Village-granted RBAC dashboard roles get FORBIDDEN here, so their tile reads 0.
  return trpc.metricDashboard.tokenSaleTotal
    .query({
      ...(created?.$gte && { createdAfter: iso(created.$gte) }),
      ...(created?.$lte && { createdBefore: iso(created.$lte) }),
    })
    .catch(() => 0);
};
