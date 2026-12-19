import { act, render } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';

import messagesBase from '../../../locales/base-en.json';
import { loadBookingsInRange } from '../../../utils/bookings';
import DashboardBookings from '../DashboardBookings';

jest.mock('../../../contexts/platform', () => ({
  usePlatform: () => ({ platform: { booking: { find: () => null } } }),
}));
jest.mock('../../../hooks/useConfig', () => ({
  useConfig: () => ({ TIME_ZONE: 'Europe/Lisbon' }),
}));
jest.mock('../../../utils/listings', () => ({
  useListings: () => null,
}));
jest.mock('../../../utils/bookings', () => ({
  loadBookingsInRange: jest.fn(() => Promise.resolve()),
}));
jest.mock('../ChargedAwaitingSettlement', () => () => null);
jest.mock('../AutoCancelExemptStays', () => () => null);
jest.mock('../TokenCreditAwardStays', () => () => null);
jest.mock('../OccupancyCard', () => () => null);
jest.mock('../OccupancyByListing', () => () => null);

const DAY = 24 * 60 * 60 * 1000;
const MOUNTED_AT = new Date('2031-05-10T12:00:00.000Z').getTime();
const RANGE_CHANGED_AT = MOUNTED_AT + 5 * DAY;

type LoadedFilter = {
  where: { start: { $lte: Date }; end: { $gte: unknown } };
};

const arrivingNow = () => {
  const calls = jest.mocked(loadBookingsInRange).mock.calls;
  const filter = calls[calls.length - 2][1] as unknown as LoadedFilter;
  return Number(filter.where.end.$gte);
};
const departingNow = () => {
  const calls = jest.mocked(loadBookingsInRange).mock.calls;
  const filter = calls[calls.length - 1][1] as unknown as LoadedFilter;
  return filter.where.start.$lte.getTime();
};

const flushLoads = () => act(() => Promise.resolve());

const ui = (timeFrame: string) => (
  <NextIntlClientProvider
    locale="en"
    messages={messagesBase as any}
    timeZone="Europe/Lisbon"
  >
    <DashboardBookings timeFrame={timeFrame} fromDate="" toDate="" />
  </NextIntlClientProvider>
);

describe('DashboardBookings arriving and departing', () => {
  afterEach(() => {
    jest.useRealTimers();
  });

  it('computes them from the time the range loads, not from module load', async () => {
    jest.useFakeTimers({ now: MOUNTED_AT });
    const { rerender } = render(ui('month'));
    await flushLoads();

    expect(arrivingNow()).toBe(MOUNTED_AT);
    expect(departingNow()).toBe(MOUNTED_AT);

    jest.setSystemTime(RANGE_CHANGED_AT);
    rerender(ui('year'));
    await flushLoads();

    expect(arrivingNow()).toBe(RANGE_CHANGED_AT);
    expect(departingNow()).toBe(RANGE_CHANGED_AT);
  });
});
