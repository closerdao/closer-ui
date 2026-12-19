import { useCallback, useEffect, useState } from 'react';

import type { Event } from '../types';
import { CalendarPeriod, midnight } from '../utils/bookingCalendar.helpers';
import { fetchEventsByStartEndingAfter } from '../utils/events';

// shortcut: one page of the API's largest size, earliest start first; page through when a village holds more than 500 events still to end.
const MAX_EVENTS = 500;

type BlockingRead = { key: string; events: Event[]; error?: unknown };

// Events closing the whole property that end on or after the period's first day; a response for a period no longer on screen is dropped.
export const useBlockingEvents = (
  period: CalendarPeriod,
  timeZone: string | undefined,
) => {
  const [version, setVersion] = useState(0);
  const key = `${period.start}/${timeZone ?? ''}/${version}`;
  const [read, setRead] = useState<BlockingRead>();

  useEffect(() => {
    let cancelled = false;
    fetchEventsByStartEndingAfter(midnight(period.start, timeZone), MAX_EVENTS)
      .then(
        (events): BlockingRead => ({
          key,
          events: events.filter((event) => event?.blocksBookingCalendar),
        }),
        (error): BlockingRead => ({ key, events: [], error }),
      )
      .then((result) => {
        if (!cancelled) setRead(result);
      });
    return () => {
      cancelled = true;
    };
  }, [key]);

  // The last read stays on screen while the next loads, so the row does not blink on every period.
  return {
    events: read?.events ?? [],
    error: read?.key === key ? read.error : undefined,
    reload: useCallback(() => setVersion((v) => v + 1), []),
  };
};
