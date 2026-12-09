import { useMemo, useState } from 'react';

import dayjs from 'dayjs';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useTranslations } from 'next-intl';

import { useBookingsInPeriod } from '../../hooks/useBookingsInPeriod';
import { useConfig } from '../../hooks/useConfig';
import { Listing } from '../../types';
import { formatAssignedUnits } from '../../utils/assignedUnits.helpers';
import {
  CalendarMode,
  DayKey,
  PlacedBooking,
  getPeriod,
  gridDays,
  placeBookings,
  shiftAnchor,
  toDayKey,
} from '../../utils/bookingCalendar.helpers';
import { cn } from '../../utils/cn';
import { parseMessageFromError } from '../../utils/common';
import { ErrorMessage, Spinner } from '../ui';

const MONTH_CELL_LIMIT = 3;

const STATUS_COLORS: Record<string, string> = {
  paid: 'bg-green-500',
  'checked-in': 'bg-blue-500',
  'checked-out': 'bg-gray-400',
};

type CalendarBooking = {
  id: string;
  start: string;
  end: string;
  status: string;
  guestName: string;
  unitLabel: string;
};

const BookingChip = ({
  placed,
}: {
  placed: PlacedBooking<CalendarBooking>;
}) => {
  const t = useTranslations();
  const { booking, continuesFromPrevious, continuesToNext } = placed;
  const status = t(`bookings_filter_status_${booking.status}`);
  return (
    <a
      href={`/stay/${booking.id}`}
      target="_blank"
      rel="noopener noreferrer"
      title={`${booking.guestName} · ${booking.unitLabel} (${status})`}
      className={cn(
        'block truncate rounded px-1.5 py-0.5 text-xs font-medium text-white hover:brightness-110',
        STATUS_COLORS[booking.status] || 'bg-gray-500',
        continuesFromPrevious && 'rounded-l-none',
        continuesToNext && 'rounded-r-none',
      )}
    >
      {booking.guestName}
      <span className="font-normal opacity-80"> · {booking.unitLabel}</span>
      <span className="sr-only"> ({status})</span>
    </a>
  );
};

const BookingPeriodCalendar = ({
  listings,
  listingsError,
}: {
  listings: Listing[] | undefined;
  listingsError?: unknown;
}) => {
  const t = useTranslations();
  const { TIME_ZONE } = useConfig() || {};
  const today = toDayKey(new Date(), TIME_ZONE);
  const [mode, setMode] = useState<CalendarMode>('month');
  const [anchor, setAnchor] = useState<DayKey>(today);
  const period = useMemo(() => getPeriod(mode, anchor), [mode, anchor]);

  const {
    bookings,
    users,
    error: bookingsError,
    isLoading,
  } = useBookingsInPeriod(period, TIME_ZONE);
  const error = listingsError ?? bookingsError;
  const isReady = Boolean(error) || (!isLoading && listings !== undefined);

  const bookingsByDay = useMemo(() => {
    if (!isReady || !listings) return {};
    const listingsById = new Map(listings.map((l) => [l._id, l]));
    const usersById = new Map(users.map((u) => [u._id, u]));
    const calendarBookings: CalendarBooking[] = [];
    bookings.forEach((booking) => {
      const listing = listingsById.get(booking.listing);
      if (!listing) return;
      const guest = usersById.get(booking.createdBy);
      calendarBookings.push({
        id: booking._id,
        start: booking.start,
        end: booking.end,
        status: booking.status,
        guestName:
          guest?.screenname ||
          guest?.email ||
          t('bookings_accomodation_step_guest'),
        unitLabel:
          formatAssignedUnits(listing, booking.roomOrBedNumbers, t) ||
          listing.name,
      });
    });
    return placeBookings(calendarBookings, period, TIME_ZONE);
  }, [isReady, listings, users, bookings, period, t, TIME_ZONE]);

  const isEmpty = isReady && !error && Object.keys(bookingsByDay).length === 0;
  const days = gridDays(period);
  const weekdays = gridDays(getPeriod('week', today)).map((day) =>
    dayjs(day).format('ddd'),
  );
  const title =
    mode === 'month'
      ? dayjs(period.start).format('MMMM YYYY')
      : `${dayjs(period.start).format('D MMM')} – ${dayjs(period.end).format('D MMM YYYY')}`;

  const showWeekLabel = (day: DayKey) =>
    t('booking_calendar_show_week', { date: dayjs(day).format('D MMMM YYYY') });

  const showWeek = (day: DayKey) => {
    setMode('week');
    setAnchor(day);
  };

  const modeButton = (value: CalendarMode, label: string) => (
    <button
      type="button"
      aria-pressed={mode === value}
      onClick={() => setMode(value)}
      className={cn(
        'rounded-full px-3 py-1 text-sm',
        mode === value ? 'bg-accent-light' : 'bg-white',
      )}
    >
      {label}
    </button>
  );

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex rounded-full border border-gray-300 p-[2px]">
          {modeButton('month', t('booking_calendar_month'))}
          {modeButton('week', t('booking_calendar_week'))}
        </div>
        <h2 className="order-last w-full text-lg font-semibold sm:order-none sm:w-auto">
          {title}
        </h2>
        <div className="flex items-center gap-1">
          <button
            type="button"
            aria-label={t('booking_calendar_previous')}
            onClick={() => setAnchor(shiftAnchor(mode, anchor, -1))}
            className="rounded-full border border-gray-300 p-1.5 hover:bg-gray-50"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => setAnchor(today)}
            className="rounded-full border border-gray-300 px-3 py-1 text-sm hover:bg-gray-50"
          >
            {t('booking_calendar_today')}
          </button>
          <button
            type="button"
            aria-label={t('booking_calendar_next')}
            onClick={() => setAnchor(shiftAnchor(mode, anchor, 1))}
            className="rounded-full border border-gray-300 p-1.5 hover:bg-gray-50"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </div>

      {error ? <ErrorMessage error={parseMessageFromError(error)} /> : null}
      {isEmpty && <p className="text-sm text-gray-500">{t('no_bookings')}</p>}

      <div className="relative" aria-busy={!isReady}>
        {mode === 'month' ? (
          <div className="grid grid-cols-7 overflow-hidden rounded-lg border border-gray-200 bg-white">
            {weekdays.map((weekday) => (
              <div
                key={weekday}
                className="border-b border-gray-200 bg-gray-50 py-1 text-center text-xs font-medium text-gray-600"
              >
                {weekday}
              </div>
            ))}
            {days.map((day, index) => {
              if (!day) {
                return (
                  <div
                    key={`pad-${index}`}
                    className="min-h-[3.5rem] border-b border-r border-gray-100 bg-gray-50 md:min-h-[7rem]"
                  />
                );
              }
              const placed = bookingsByDay[day] ?? [];
              const hidden = placed.length - MONTH_CELL_LIMIT;
              return (
                <div
                  key={day}
                  className={cn(
                    'flex min-h-[3.5rem] min-w-0 flex-col gap-0.5 border-b border-r border-gray-100 p-1 md:min-h-[7rem]',
                    day === today && 'bg-blue-50',
                  )}
                >
                  <button
                    type="button"
                    onClick={() => showWeek(day)}
                    aria-label={showWeekLabel(day)}
                    className="self-start rounded px-1 text-sm font-medium hover:bg-gray-100"
                  >
                    {dayjs(day).format('D')}
                  </button>
                  {placed.length > 0 && (
                    <span className="self-center rounded-full bg-gray-200 px-1.5 text-xs md:hidden">
                      {placed.length}
                    </span>
                  )}
                  <div className="hidden flex-col gap-0.5 md:flex">
                    {placed.slice(0, MONTH_CELL_LIMIT).map((p) => (
                      <BookingChip key={p.booking.id} placed={p} />
                    ))}
                    {hidden > 0 && (
                      <button
                        type="button"
                        onClick={() => showWeek(day)}
                        aria-label={`${t('booking_calendar_more', { count: hidden })}: ${showWeekLabel(day)}`}
                        className="self-start px-1 text-xs text-gray-600 hover:underline"
                      >
                        {t('booking_calendar_more', { count: hidden })}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="grid grid-cols-1 overflow-hidden rounded-lg border border-gray-200 bg-white md:grid-cols-7">
            {days.map((day) =>
              day ? (
                <section
                  key={day}
                  className={cn(
                    'flex min-w-0 flex-col gap-1 border-b border-gray-100 p-2 md:min-h-[16rem] md:border-r',
                    day === today && 'bg-blue-50',
                  )}
                >
                  <h3 className="text-sm font-medium text-gray-700">
                    {dayjs(day).format('ddd D')}
                  </h3>
                  {(bookingsByDay[day] ?? []).map((p) => (
                    <BookingChip key={p.booking.id} placed={p} />
                  ))}
                </section>
              ) : null,
            )}
          </div>
        )}

        {!isReady && (
          <div className="absolute inset-0 flex items-center justify-center bg-white/60">
            <Spinner />
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-4 text-sm text-gray-600">
        {Object.entries(STATUS_COLORS).map(([status, color]) => (
          <div key={status} className="flex items-center gap-2">
            <div className={cn('h-4 w-4 rounded', color)} />
            <span>{t(`bookings_filter_status_${status}`)}</span>
          </div>
        ))}
      </div>
    </div>
  );
};

export default BookingPeriodCalendar;
