import dayjs from 'dayjs';

import type { BookingRulesConfig } from '../../types/api';
import {
  ARRIVAL_WEEKDAYS,
  arrivalRulesForRoles,
  defaultArrival,
  firstOpenArrival,
  isArrivalBlocked,
  projectWindowDefaultRange,
} from '../arrivalBlocks.helpers';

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
      firstOpenArrival(weekend, dayjs('2030-04-13'))?.format('YYYY-MM-DD'),
    ).toBe('2030-04-15');
    expect(
      firstOpenArrival(weekend, dayjs('2030-04-12'))?.format('YYYY-MM-DD'),
    ).toBe('2030-04-12');
  });

  it('finds no arrival when every weekday, or every scanned date, is closed', () => {
    expect(
      firstOpenArrival(
        rules({ arrivalBlockedWeekdays: [...ARRIVAL_WEEKDAYS] }),
        dayjs('2030-04-13'),
      ),
    ).toBeNull();
    expect(
      firstOpenArrival(
        rules({
          arrivalBlockedPeriods: [{ start: '2030-04-13', end: '2031-04-13' }],
        }),
        dayjs('2030-04-13'),
      ),
    ).toBeNull();
  });
});

describe('defaultArrival', () => {
  // Two weeks from 2030-03-30 is Saturday 2030-04-13.
  const today = dayjs('2030-03-30');
  const weekend = rules({ arrivalBlockedWeekdays: ['saturday', 'sunday'] });

  it('moves two weeks out to the next open day inside the booking horizon', () => {
    expect(defaultArrival(weekend, 90, today)?.format('YYYY-MM-DD')).toBe(
      '2030-04-15',
    );
    expect(defaultArrival(weekend, 0, today)?.format('YYYY-MM-DD')).toBe(
      '2030-04-15',
    );
  });

  it('finds none when the next open day is past the horizon', () => {
    expect(defaultArrival(weekend, 15, today)).toBeNull();
  });
});

describe('arrivalRulesForRoles', () => {
  it('lifts the rules for admins and space hosts only', () => {
    const weekend = rules({ arrivalBlockedWeekdays: ['saturday'] });
    expect(arrivalRulesForRoles(weekend, ['admin'])).toBeUndefined();
    expect(arrivalRulesForRoles(weekend, ['space-host'])).toBeUndefined();
    expect(arrivalRulesForRoles(weekend, ['member'])).toBe(weekend);
    expect(arrivalRulesForRoles(weekend, undefined)).toBe(weekend);
  });
});

describe('projectWindowDefaultRange', () => {
  const weekend = rules({ arrivalBlockedWeekdays: ['saturday', 'sunday'] });
  const window = { start: '2030-04-13', end: '2030-05-31' };

  it('moves a window start on a closed day to the next open arrival', () => {
    // Two weeks from 2030-03-01 falls before the window, so its start (a Saturday) is wanted.
    expect(
      projectWindowDefaultRange(weekend, window, 3, dayjs('2030-03-01')),
    ).toEqual({ start: '2030-04-15', end: '2030-04-18' });
  });

  it('moves the two-weeks-out default off a closed day, inside the window', () => {
    expect(
      projectWindowDefaultRange(weekend, window, 3, dayjs('2030-04-06')),
    ).toEqual({ start: '2030-04-22', end: '2030-04-25' });
  });

  it('keeps the old default without rules', () => {
    expect(
      projectWindowDefaultRange(null, window, 3, dayjs('2030-03-01')),
    ).toEqual({ start: '2030-04-13', end: '2030-04-16' });
  });

  it('gives no default when no open arrival leaves the minimum stay inside the window', () => {
    const saturdayToMonday = { start: '2030-04-13', end: '2030-04-15' };
    expect(
      projectWindowDefaultRange(
        weekend,
        saturdayToMonday,
        2,
        dayjs('2030-03-01'),
      ),
    ).toBeNull();
    // Monday the 15th plus five nights overruns the Friday the window ends.
    const oneWeek = { start: '2030-04-13', end: '2030-04-19' };
    expect(
      projectWindowDefaultRange(weekend, oneWeek, 5, dayjs('2030-03-01')),
    ).toBeNull();
    expect(
      projectWindowDefaultRange(weekend, oneWeek, 4, dayjs('2030-03-01')),
    ).toEqual({ start: '2030-04-15', end: '2030-04-19' });
  });
});
