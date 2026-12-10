import type { NextPageContext } from 'next';

import AffiliateLandingPage from '../pages/affiliate';
import FoodPage from '../pages/food';
import EditFoodPage from '../pages/food/[slug]/edit';
import CreateFoodPage from '../pages/food/create';
import TokenSaleBeforeYouBeginPage from '../pages/token/before-you-begin';
import TokenSaleCheckoutPage from '../pages/token/checkout';
import VolunteerApplicationPage from '../pages/volunteer/apply';

const mockConfig: Record<string, unknown> = {};
jest.mock('../configCached', () => ({
  __esModule: true,
  get default() {
    return mockConfig;
  },
}));
jest.mock('../utils/trpc', () => require('./trpcMock').mockTrpcModule());

type GatedPage = {
  getInitialProps?: (context: NextPageContext) => unknown;
};

const statusOf = async (page: GatedPage) => {
  const res = { statusCode: 200 };
  await page.getInitialProps?.({ res } as unknown as NextPageContext);
  return res.statusCode;
};

const ENV_KEYS = [
  'NEXT_PUBLIC_FEATURE_TOKEN_SALE',
  'NEXT_PUBLIC_FEATURE_AFFILIATE',
  'NEXT_PUBLIC_FEATURE_BOOKING',
  'NEXT_PUBLIC_FEATURE_VOLUNTEERING',
];
const savedEnv = Object.fromEntries(ENV_KEYS.map((k) => [k, process.env[k]]));

afterEach(() => {
  for (const k of ENV_KEYS) {
    if (savedEnv[k] === undefined) delete process.env[k];
    else process.env[k] = savedEnv[k];
  }
  for (const k of Object.keys(mockConfig)) delete mockConfig[k];
});

describe.each([
  ['/token/checkout', TokenSaleCheckoutPage, 'NEXT_PUBLIC_FEATURE_TOKEN_SALE'],
  [
    '/token/before-you-begin',
    TokenSaleBeforeYouBeginPage,
    'NEXT_PUBLIC_FEATURE_TOKEN_SALE',
  ],
])('%s', (_route, page, flag) => {
  it('is a 404 while its feature flag is off', async () => {
    delete process.env[flag];
    expect(await statusOf(page as GatedPage)).toBe(404);
  });

  it('keeps 200 when the flag is on', async () => {
    process.env[flag] = 'true';
    expect(await statusOf(page as GatedPage)).toBe(200);
  });
});

describe.each([
  [
    '/affiliate',
    AffiliateLandingPage,
    'affiliate',
    'NEXT_PUBLIC_FEATURE_AFFILIATE',
  ],
  [
    '/volunteer/apply',
    VolunteerApplicationPage,
    'volunteering',
    'NEXT_PUBLIC_FEATURE_VOLUNTEERING',
  ],
])('%s', (_route, page, slug, flag) => {
  it('is a 404 while its config switch is off', async () => {
    process.env[flag] = 'true';
    mockConfig[slug] = { enabled: false };
    expect(await statusOf(page as GatedPage)).toBe(404);
  });

  it('is a 404 while its feature flag is off', async () => {
    delete process.env[flag];
    mockConfig[slug] = { enabled: true };
    expect(await statusOf(page as GatedPage)).toBe(404);
  });

  it('keeps 200 when both are on', async () => {
    process.env[flag] = 'true';
    mockConfig[slug] = { enabled: true };
    expect(await statusOf(page as GatedPage)).toBe(200);
  });
});

describe.each([
  ['/food', FoodPage],
  ['/food/create', CreateFoodPage],
  ['/food/[slug]/edit', EditFoodPage],
])('%s', (_route, page) => {
  it('is a 404 while booking is off', async () => {
    process.env.NEXT_PUBLIC_FEATURE_BOOKING = 'true';
    mockConfig.booking = { enabled: false };
    expect(await statusOf(page as GatedPage)).toBe(404);
  });

  it('is a 404 while the booking feature flag is off', async () => {
    delete process.env.NEXT_PUBLIC_FEATURE_BOOKING;
    mockConfig.booking = { enabled: true };
    expect(await statusOf(page as GatedPage)).toBe(404);
  });

  it('keeps 200 when booking is on', async () => {
    process.env.NEXT_PUBLIC_FEATURE_BOOKING = 'true';
    mockConfig.booking = { enabled: true };
    expect(await statusOf(page as GatedPage)).toBe(200);
  });
});
