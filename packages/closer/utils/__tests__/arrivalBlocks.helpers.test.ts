import dayjs from 'dayjs';

import type { BookingRulesConfig } from '../../types/api';
import { firstOpenArrival, isArrivalBlocked } from '../arrivalBlocks.helpers';

const rules = (
  value: Partial<BookingRulesConfig> = {},
): BookingRulesConfig => ({ enabled: true, elements: [], ...value });

// 2030-04-13 is a Saturday.
describe('isArrivalBlocked', () => {
  it('blocks nothing without rules, or while the rules are off', () => {
    expect(isArrivalBlocked(null, '2030-04-13')).toBe(false);
    expect(
      isArrivalBlocked(
        rules({ enabled: false, arrivalBlockedWeekdays: ['saturday'] }),
        '2030-04-13',
      ),
    ).toBe(false);
  });

  it('blocks the configured weekdays, in any case', () => {
    const weekend = rules({ arrivalBlockedWeekdays: ['Saturday', 'sunday'] });
    expect(isArrivalBlocked(weekend, '2030-04-13')).toBe(true);
    expect(isArrivalBlocked(weekend, '2030-04-14')).toBe(true);
    expect(isArrivalBlocked(weekend, '2030-04-12')).toBe(false);
  });

  it('blocks a single date and an inclusive period', () => {
    const closed = rules({
      arrivalBlockedPeriods: [
        { start: '2030-04-10' },
        { start: '2030-07-01', end: '2030-08-31' },
      ],
    });
    expect(isArrivalBlocked(closed, '2030-04-10')).toBe(true);
    expect(isArrivalBlocked(closed, '2030-04-11')).toBe(false);
    expect(isArrivalBlocked(closed, '2030-07-01')).toBe(true);
    expect(isArrivalBlocked(closed, '2030-08-31')).toBe(true);
    expect(isArrivalBlocked(closed, '2030-09-01')).toBe(false);
  });

  it(`reads a picked day as the calendar day clicked, with the browser in ${process.env.TZ}`, () => {
    const closed = rules({ arrivalBlockedPeriods: [{ start: '2030-04-10' }] });
    expect(isArrivalBlocked(closed, new Date(2030, 3, 10))).toBe(true);
    expect(isArrivalBlocked(closed, new Date(2030, 3, 9, 23, 59))).toBe(false);
  });
});

describe('isArrivalBlocked with a forced day', () => {
  it('leaves the forced day open and nothing else', () => {
    const weekend = rules({ arrivalBlockedWeekdays: ['saturday'] });
    expect(isArrivalBlocked(weekend, '2030-04-13', '2030-04-13')).toBe(false);
    expect(isArrivalBlocked(weekend, '2030-04-20', '2030-04-13')).toBe(true);
  });
});

describe('firstOpenArrival', () => {
  it('moves a default arrival to the next open day', () => {
    const weekend = rules({ arrivalBlockedWeekdays: ['saturday', 'sunday'] });
    expect(
      firstOpenArrival(weekend, dayjs('2030-04-13')).format('YYYY-MM-DD'),
    ).toBe('2030-04-15');
    expect(
      firstOpenArrival(weekend, dayjs('2030-04-12')).format('YYYY-MM-DD'),
    ).toBe('2030-04-12');
  });
});
