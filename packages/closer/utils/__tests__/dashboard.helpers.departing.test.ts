import { toInRangeInput } from '../bookings';
import { getDepartingBookingsFilter } from '../dashboard.helpers';

describe('getDepartingBookingsFilter', () => {
  it('asks for stays already started, not upcoming ones', () => {
    const now = Date.parse('2026-03-10T12:00:00.000Z');

    const input = toInRangeInput(getDepartingBookingsFilter(now));

    expect(input).toMatchObject({
      startBefore: '2026-03-10T12:00:00.000Z',
      endAfter: '2026-03-07T12:00:00.000Z',
    });
    expect(input).not.toHaveProperty('startAfter');
    expect(input.statuses).toEqual(
      expect.arrayContaining(['checked-in', 'checked-out']),
    );
  });
});
