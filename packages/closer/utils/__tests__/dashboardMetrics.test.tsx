import { TRPCClientError } from '@trpc/client';

import {
  fetchDashboardStat,
  fetchMetricsDashboard,
  fetchTokenSales,
  findMetricPoints,
  loadMetricCount,
  loadMetricPoints,
  toMetricFilterInput,
} from '../dashboardMetrics';
import { getDashboardStatSpecs } from '../dashboardStats.helpers';
import { readMetricsApiMessage } from '../metricsDashboard.helpers';
import * as builders from '../performance.utils';
import { trpc } from '../trpc';
import fixture from './metricFilters.json';

jest.mock('../trpc', () => {
  const procedures = [
    'kpi',
    'byCategory',
    'dailyTrends',
    'tokenFunnel',
    'bookingFunnel',
    'subscriptionsFunnel',
    'citizenshipFunnel',
    'coHousingFunnel',
    'signupFunnel',
    'fundraiserFunnel',
    'navigationTop',
    'tokenSales',
    'count',
    'sumPoints',
    'tokenSaleTotal',
  ];
  return {
    ...jest.requireActual('../trpc'),
    trpc: {
      metricDashboard: Object.fromEntries(
        procedures.map((name) => [name, { query: jest.fn() }]),
      ),
      booking: { stats: { query: jest.fn() } },
    },
  };
});

const dashboard = trpc.metricDashboard as unknown as Record<
  string,
  { query: jest.Mock }
>;

const trpcError = (code: string, httpStatus: number, message: string) =>
  new TRPCClientError(message, {
    result: {
      error: {
        message,
        code: -32004,
        data: { code, httpStatus, zodError: null },
      },
    },
  });

const START = '2030-03-01T00:00:00.000Z';
const END = '2030-03-31T23:59:59.999Z';

const PROCEDURES = [
  'kpi',
  'byCategory',
  'dailyTrends',
  'tokenFunnel',
  'bookingFunnel',
  'subscriptionsFunnel',
  'citizenshipFunnel',
  'coHousingFunnel',
  'signupFunnel',
  'fundraiserFunnel',
  'navigationTop',
  'tokenSales',
];

beforeEach(() => {
  jest.clearAllMocks();
});

describe('fetchMetricsDashboard', () => {
  it('calls the twelve procedures', async () => {
    PROCEDURES.forEach((name) =>
      dashboard[name].query.mockResolvedValue([name]),
    );

    const settled = await fetchMetricsDashboard({
      start: START,
      end: END,
      categories: 'booking,token',
      limit: 25,
    });

    const scoped = { start: START, end: END, categories: ['booking', 'token'] };
    const range = { start: START, end: END };
    expect(dashboard.kpi.query).toHaveBeenCalledWith(scoped);
    expect(dashboard.byCategory.query).toHaveBeenCalledWith(scoped);
    expect(dashboard.dailyTrends.query).toHaveBeenCalledWith(scoped);
    [
      'tokenFunnel',
      'bookingFunnel',
      'subscriptionsFunnel',
      'citizenshipFunnel',
      'coHousingFunnel',
      'signupFunnel',
      'fundraiserFunnel',
    ].forEach((name) =>
      expect(dashboard[name].query).toHaveBeenCalledWith(range),
    );
    expect(dashboard.navigationTop.query).toHaveBeenCalledWith({
      start: START,
      end: END,
      limit: 25,
    });
    expect(dashboard.tokenSales.query).toHaveBeenCalledWith();
    expect(settled.map((s) => s.status === 'fulfilled' && s.value)).toEqual(
      PROCEDURES.map((name) => [name]),
    );
  });

  it('sends no categories over tRPC when none are picked', async () => {
    PROCEDURES.forEach((name) => dashboard[name].query.mockResolvedValue([]));

    await fetchMetricsDashboard({ start: START, end: END, limit: 50 });

    expect(dashboard.kpi.query).toHaveBeenCalledWith({
      start: START,
      end: END,
    });
  });

  it.each([
    ['FORBIDDEN', 403],
    ['UNAUTHORIZED', 401],
  ])('rejects %s as legacy 401', async (code, httpStatus) => {
    PROCEDURES.forEach((name) =>
      dashboard[name].query.mockRejectedValue(
        trpcError(code, httpStatus, 'Not allowed'),
      ),
    );

    const settled = await fetchMetricsDashboard({
      start: START,
      end: END,
      limit: 50,
    });

    settled.forEach((s) => {
      expect(s.status).toBe('rejected');
      expect((s as PromiseRejectedResult).reason.response).toEqual({
        status: 401,
        data: { error: 'Not allowed' },
      });
    });
  });

  it('keeps a BAD_REQUEST message where the page reads it', async () => {
    PROCEDURES.forEach((name) => dashboard[name].query.mockResolvedValue([]));
    dashboard.kpi.query.mockRejectedValue(
      trpcError('BAD_REQUEST', 400, 'start must be before or equal to end.'),
    );

    const settled = await fetchMetricsDashboard({
      start: END,
      end: START,
      limit: 50,
    });

    expect((settled[0] as PromiseRejectedResult).reason.response).toEqual({
      status: 400,
      data: { error: 'start must be before or equal to end.' },
    });
    expect(
      readMetricsApiMessage((settled[0] as PromiseRejectedResult).reason),
    ).toBe('start must be before or equal to end.');
    expect(settled[1].status).toBe('fulfilled');
  });
});

describe('fetchTokenSales', () => {
  const rows = [{ value: '5', created: START }];

  it('reads metricDashboard.tokenSales', async () => {
    dashboard.tokenSales.query.mockResolvedValue(rows);

    await expect(fetchTokenSales()).resolves.toEqual(rows);
  });
});

type FixtureRow = {
  builder: string;
  args: { fromDate: string; toDate: string; timeFrame: string } | null;
  sent: Record<string, any>;
  input: Record<string, unknown>;
};

const rows = fixture.filters as FixtureRow[];
const builderRows = rows.filter((row) => row.args && row.builder in builders);

describe('the eleven metric builders against closer-api-trpc fixtures', () => {
  it('covers every builder the API fixture captured', () => {
    expect(new Set(builderRows.map((row) => row.builder)).size).toBe(11);
  });

  it.each(rows.map((row) => [row.builder, row] as const))(
    '%s maps its where onto the matching tRPC filter',
    (_name, row) => {
      expect(toMetricFilterInput(row.sent)).toEqual(row.input);
    },
  );

  it('maps an invalid custom date to the epoch legacy queried instead of throwing', () => {
    const { where } = builders.generateTokenSalesFilter({
      fromDate: '',
      toDate: '',
      timeFrame: 'custom',
      event: 'page-view',
    });
    const epoch = new Date(0).toISOString();

    expect(JSON.parse(JSON.stringify(where)).created).toEqual({
      $gte: null,
      $lte: null,
    });
    expect(toMetricFilterInput(where)).toMatchObject({
      createdAfter: epoch,
      createdBefore: epoch,
    });
  });

  // The builders read the date range in local time, so `created` is checked against getStartAndEndDate.
  it.each(builderRows.map((row) => [row.builder, row] as const))(
    '%s still sends the where legacy sent',
    (_name, row) => {
      const args = row.args!;
      const build = (builders as unknown as Record<string, (a: any) => any>)[
        row.builder
      ];
      const { where, limit } = build(args);
      const { created, ...rest } = JSON.parse(JSON.stringify(where));
      const { created: sentCreated, ...sentRest } = row.sent;
      expect(Object.keys(where)).toEqual(Object.keys(row.sent));
      expect(JSON.stringify(rest)).toBe(JSON.stringify(sentRest));
      expect(limit).toBeGreaterThan(0);
      if (args.timeFrame === 'allTime') {
        expect(created).toBeUndefined();
        expect(sentCreated).toBeUndefined();
        return;
      }
      const { startDate, endDate } = builders.getStartAndEndDate(
        args.timeFrame,
        args.fromDate,
        args.toDate,
      );
      expect(created).toEqual({
        $gte: startDate.toISOString(),
        $lte: endDate.toISOString(),
      });
      expect(toMetricFilterInput(where)).toEqual({
        ...row.input,
        createdAfter: startDate.toISOString(),
        createdBefore: endDate.toISOString(),
      });
    },
  );
});

describe('loadMetricCount', () => {
  const filter = builders.generateTokenSalesFilter({
    fromDate: '',
    toDate: '',
    timeFrame: 'allTime',
    event: ['buy-tokens', 'open-flow'],
  });
  const platform = () => ({
    metric: { getCount: jest.fn(), setCount: jest.fn() },
  });

  it('stores metricDashboard.count under the same filter', async () => {
    dashboard.count.query.mockResolvedValue(9);
    const store = platform();

    await loadMetricCount(store, filter);

    expect(dashboard.count.query).toHaveBeenCalledWith({
      events: ['buy-tokens', 'open-flow'],
      categoryValuePairs: [
        { category: 'token' },
        { category: 'engagement', value: 'token-sale' },
      ],
    });
    expect(store.metric.setCount).toHaveBeenCalledWith(filter, 9);
    expect(store.metric.getCount).not.toHaveBeenCalled();
  });

  it.each(
    ['successFilter', 'affiliatePageView'].map(
      (name) => [name, rows.find((row) => row.builder === name)!] as const,
    ),
  )('counts the fixture %s with its fixture input', async (_name, row) => {
    dashboard.count.query.mockResolvedValue(2);
    const store = platform();
    const sent = { where: row.sent };

    await loadMetricCount(store, sent);

    expect(dashboard.count.query).toHaveBeenCalledWith(row.input);
    expect(store.metric.setCount).toHaveBeenCalledWith(sent, 2);
  });

  it('sends value for the affiliate traffic count', async () => {
    dashboard.count.query.mockResolvedValue(4);
    const store = platform();
    const traffic = {
      where: {
        event: 'referral-view',
        value: 'user-1',
        created: { $gte: '2030-07-01', $lte: '2030-07-31' },
      },
    };

    await loadMetricCount(store, traffic);

    expect(dashboard.count.query).toHaveBeenCalledWith({
      events: ['referral-view'],
      value: 'user-1',
      createdAfter: '2030-07-01T00:00:00.000Z',
      createdBefore: '2030-07-31T00:00:00.000Z',
    });
    expect(store.metric.setCount).toHaveBeenCalledWith(traffic, 4);
  });

  it('leaves the store alone when the count fails', async () => {
    dashboard.count.query.mockRejectedValue(
      trpcError('FORBIDDEN', 403, 'Not allowed'),
    );
    const store = platform();

    await expect(loadMetricCount(store, filter)).resolves.toBeUndefined();
    expect(store.metric.setCount).not.toHaveBeenCalled();
  });
});

describe('loadMetricPoints and findMetricPoints', () => {
  const basket = builders.generateTokenBasketFilter({
    fromDate: '',
    toDate: '',
    timeFrame: 'allTime',
  });

  it('stores metricDashboard.sumPoints', async () => {
    dashboard.sumPoints.query.mockResolvedValue(12);
    const store = {
      metric: { setSum: jest.fn(), findSum: jest.fn(() => 12) },
    };

    await loadMetricPoints(store, basket);

    expect(dashboard.sumPoints.query).toHaveBeenCalledWith({
      events: ['token-sale-success', 'purchase-complete-crypto'],
      categoryValuePairs: [
        { category: 'token', value: 'sale' },
        { category: 'engagement', value: 'token-sale' },
      ],
    });
    expect(store.metric.setSum).toHaveBeenCalledWith(basket, 12);
    expect(findMetricPoints(store, basket)).toBe(12);
    expect(store.metric.findSum).toHaveBeenCalledWith(basket);
  });
});

describe('fetchDashboardStat', () => {
  const tokensQuery = (isAllTime: boolean) => {
    const spec = getDashboardStatSpecs({
      isBookingEnabled: false,
      isSubscriptionsEnabled: false,
      isEventsEnabled: false,
      isVolunteeringEnabled: false,
      isCitizenshipEnabled: false,
      isTokenSaleEnabled: true,
      isWeb3Enabled: false,
      isAffiliateEnabled: false,
      isGovernanceEnabled: false,
      isApplicationsEnabled: false,
      isFundraiserEnabled: false,
      isLearningHubEnabled: false,
      isPaymentEnabled: false,
    }).find((s) => s.id === 'tokens')!;
    return spec.buildQuery({
      start: new Date(START),
      end: new Date(END),
      isAllTime,
    });
  };
  const tokenSaleStat = rows.find((row) => row.builder === 'tokenSaleStat')!;

  it('asks metricDashboard.tokenSaleTotal', async () => {
    dashboard.tokenSaleTotal.query.mockResolvedValue(42);

    await expect(fetchDashboardStat(tokensQuery(false))).resolves.toBe(42);
    expect(dashboard.tokenSaleTotal.query).toHaveBeenCalledWith({
      createdAfter: START,
      createdBefore: END,
    });
  });

  it('sends no range for all time and reads FORBIDDEN as 0', async () => {
    dashboard.tokenSaleTotal.query.mockRejectedValue(
      trpcError('FORBIDDEN', 403, 'Not allowed'),
    );

    await expect(fetchDashboardStat(tokensQuery(true))).resolves.toBe(0);
    expect(dashboard.tokenSaleTotal.query).toHaveBeenCalledWith({});
  });

  it('reads a booking stat from booking.stats', async () => {
    (
      trpc as unknown as { booking: { stats: { query: jest.Mock } } }
    ).booking.stats.query.mockResolvedValue({
      bookings: 4,
      nights: 9,
      guests: 6,
      eventGuests: 2,
      volunteers: 1,
    });

    await expect(
      fetchDashboardStat({ kind: 'count', model: 'booking', where: {} }),
    ).resolves.toBe(4);
  });
});
