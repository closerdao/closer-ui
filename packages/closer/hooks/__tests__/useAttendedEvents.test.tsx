import { renderHook, waitFor } from '@testing-library/react';

import { fetchAttendedEventBookings } from '../../utils/bookings';
import { fetchTicketsByCreator } from '../../utils/tickets';
import { useAttendedEvents } from '../useAttendedEvents';

jest.mock('../../utils/bookings', () => ({
  fetchAttendedEventBookings: jest.fn(),
}));
jest.mock('../../utils/tickets', () => ({
  fetchTicketsByCreator: jest.fn(),
}));

const MEMBER_ID = 'member_1';

describe('useAttendedEvents', () => {
  it('asks only for approved tickets and unions both sources', async () => {
    jest
      .mocked(fetchAttendedEventBookings)
      .mockResolvedValue([{ eventId: 'event_a' }] as never);
    jest
      .mocked(fetchTicketsByCreator)
      .mockResolvedValue([{ event: 'event_a' }, { event: 'event_b' }] as never);

    const { result } = renderHook(() => useAttendedEvents(MEMBER_ID));

    await waitFor(() =>
      expect(result.current.eventIds).toEqual(['event_a', 'event_b']),
    );
    expect(fetchTicketsByCreator).toHaveBeenCalledWith(
      MEMBER_ID,
      ['approved'],
      200,
    );
  });
});
