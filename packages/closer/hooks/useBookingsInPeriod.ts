import { useEffect, useState } from 'react';

import type { User } from '../contexts/auth/types';
import type { Booking } from '../types/booking';
import {
  CalendarPeriod,
  bookingsInPeriodFilter,
} from '../utils/bookingCalendar.helpers';
import { toInRangeInput } from '../utils/bookings';
import { throwApiError, trpc } from '../utils/trpc';
import { fetchUsersByIds } from '../utils/village.utils';

type PeriodRead = {
  key: string;
  bookings: Booking[];
  users: User[];
  error?: unknown;
};

// The period's bookings and their guests; a response for a period no longer on screen is dropped.
export const useBookingsInPeriod = (period: CalendarPeriod) => {
  const key = `${period.start}/${period.end}`;
  const [read, setRead] = useState<PeriodRead>();

  useEffect(() => {
    let cancelled = false;
    const load = async (): Promise<PeriodRead> => {
      try {
        const bookings = (await trpc.booking.inRange
          .query(toInRangeInput(bookingsInPeriodFilter(period)))
          .catch(throwApiError)) as unknown as Booking[];
        const guestIds = [
          ...new Set(bookings.map((b) => b.createdBy).filter(Boolean)),
        ] as string[];
        return { key, bookings, users: await fetchUsersByIds(guestIds) };
      } catch (error) {
        return { key, bookings: [], users: [], error };
      }
    };
    load().then((result) => {
      if (!cancelled) setRead(result);
    });
    return () => {
      cancelled = true;
    };
  }, [key]);

  const current = read?.key === key ? read : undefined;
  return {
    bookings: current?.bookings ?? [],
    users: current?.users ?? [],
    error: current?.error,
    isLoading: !current,
  };
};
