import { useEffect, useMemo, useState } from 'react';

import dayjs from 'dayjs';
import { ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react';
import { useTranslations } from 'next-intl';

import { useBookingsInPeriod } from '../../hooks/useBookingsInPeriod';
import { useConfig } from '../../hooks/useConfig';
import { useMediaQuery } from '../../hooks/useMediaQuery';
import { Listing } from '../../types';
import {
  CALENDAR_DEFAULT_STATUSES,
  CALENDAR_STATUS_OPTIONS,
  CalendarMode,
  DayKey,
  buildCalendarMatrix,
  dailyOccupancy,
  getPeriod,
  periodDays,
  shiftAnchor,
  toDayKey,
} from '../../utils/bookingCalendar.helpers';
import { cn } from '../../utils/cn';
import { parseMessageFromError } from '../../utils/common';
import StatusFilter from '../BookingsFilter/StatusFilter';
import { ErrorMessage, Spinner } from '../ui';
import DayList, { dayElementId } from './DayList';
import MonthPills from './MonthPills';
import RoomMatrix from './RoomMatrix';
import { CalendarBooking, statusColor } from './shared';

const BookingPeriodCalendar = ({
  listings,
  listingsError,
}: {
  listings: Listing[] | undefined;
  listingsError?: unknown;
}) => {
  const t = useTranslations();
  const { TIME_ZONE } = useConfig() || {};
  const isDesktop = useMediaQuery('(min-width: 768px)');
  const today = toDayKey(new Date(), TIME_ZONE);
  const [mode, setMode] = useState<CalendarMode>('fortnight');
  const [anchor, setAnchor] = useState<DayKey>(today);
  const [listingId, setListingId] = useState('');
  const [statuses, setStatuses] = useState<readonly string[]>(
    CALENDAR_DEFAULT_STATUSES,
  );
  const [showsStatuses, setShowsStatuses] = useState(false);
  const [hideEmpty, setHideEmpty] = useState(false);
  const [scrollToDay, setScrollToDay] = useState<DayKey>();
  const [pickedDay, setPickedDay] = useState<DayKey>();
  const period = useMemo(() => getPeriod(mode, anchor), [mode, anchor]);
  const days = useMemo(() => periodDays(period), [period]);

  const {
    bookings,
    users,
    error: bookingsError,
    isLoading,
  } = useBookingsInPeriod(period, TIME_ZONE, statuses);
  const error = listingsError ?? bookingsError;
  const isReady = Boolean(error) || (!isLoading && listings !== undefined);

  const matrix = useMemo(() => {
    const shown = (isReady && listings) || [];
    const usersById = new Map(users.map((u) => [u._id, u]));
    const calendarBookings: CalendarBooking[] = bookings.map((booking) => {
      const guest = usersById.get(booking.createdBy);
      return {
        id: booking._id,
        listing: booking.listing,
        start: booking.start,
        end: booking.end,
        roomOrBedNumbers: booking.roomOrBedNumbers,
        adults: booking.adults,
        status: booking.status,
        guestName:
          guest?.screenname ||
          guest?.email ||
          t('bookings_accomodation_step_guest'),
      };
    });
    return buildCalendarMatrix(
      shown,
      calendarBookings,
      period,
      TIME_ZONE,
      listingId,
    );
  }, [isReady, listings, listingId, users, bookings, period, t, TIME_ZONE]);
  const occupancy = useMemo(
    () => dailyOccupancy(matrix, days.length),
    [matrix, days],
  );

  const showsList = !isDesktop && mode === 'fortnight';
  useEffect(() => {
    if (!scrollToDay || !isReady || !showsList) return;
    document.getElementById(dayElementId(scrollToDay))?.scrollIntoView?.();
    setScrollToDay(undefined);
  }, [scrollToDay, isReady, showsList]);

  const isEmpty =
    isReady &&
    !error &&
    matrix.unassigned.length === 0 &&
    matrix.groups.every((g) => g.rows.every((r) => r.lanes.length === 0));
  const title =
    mode === 'month'
      ? dayjs(period.start).format('MMMM YYYY')
      : `${dayjs(period.start).format('D MMM')} – ${dayjs(period.end).format('D MMM YYYY')}`;

  // Toggled groups and opened days last until the period or the statuses change.
  const viewKey = `${period.start}/${period.end}/${statuses.join(',')}`;

  const showDay = (day: DayKey) => {
    setMode('fortnight');
    setAnchor(day);
    setScrollToDay(day);
    setPickedDay(day);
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
          {modeButton('fortnight', t('booking_calendar_two_weeks'))}
          {modeButton('month', t('booking_calendar_month'))}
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
        <div className="flex w-full items-center gap-2 text-sm sm:w-auto">
          <label htmlFor="booking-calendar-listing">
            {t('booking_calendar_listing_filter')}
          </label>
          <select
            id="booking-calendar-listing"
            value={listingId}
            onChange={(event) => setListingId(event.target.value)}
            className="min-w-0 flex-1 rounded-full border border-gray-300 bg-white px-3 py-1 text-sm"
          >
            <option value="">{t('booking_calendar_all_listings')}</option>
            {(listings ?? []).map((listing) => (
              <option key={listing._id} value={listing._id}>
                {listing.name}
              </option>
            ))}
          </select>
        </div>
        <button
          type="button"
          aria-expanded={showsStatuses}
          aria-controls="booking-calendar-statuses"
          onClick={() => setShowsStatuses(!showsStatuses)}
          className="flex items-center gap-1 rounded-full border border-gray-300 px-3 py-1 text-sm hover:bg-gray-50"
        >
          {t('booking_card_status')}
          <ChevronDown
            className={cn('h-4 w-4', showsStatuses && 'rotate-180')}
          />
        </button>
        {isDesktop && (
          <button
            type="button"
            aria-pressed={hideEmpty}
            onClick={() => setHideEmpty(!hideEmpty)}
            className={cn(
              'rounded-full border border-gray-300 px-3 py-1 text-sm',
              hideEmpty ? 'bg-accent-light' : 'bg-white hover:bg-gray-50',
            )}
          >
            {t('booking_calendar_hide_empty')}
          </button>
        )}
      </div>
      {showsStatuses && (
        <div
          id="booking-calendar-statuses"
          className="rounded-lg border border-gray-200 bg-white p-3"
        >
          <StatusFilter
            options={CALENDAR_STATUS_OPTIONS}
            defaults={CALENDAR_DEFAULT_STATUSES}
            statuses={statuses}
            onChange={setStatuses}
          />
        </div>
      )}

      {error ? <ErrorMessage error={parseMessageFromError(error)} /> : null}
      {isEmpty && <p className="text-sm text-gray-500">{t('no_bookings')}</p>}

      <div className="relative" aria-busy={!isReady}>
        {isDesktop ? (
          <RoomMatrix
            key={viewKey}
            matrix={matrix}
            days={days}
            today={today}
            caption={title}
            hideEmpty={hideEmpty}
          />
        ) : mode === 'month' ? (
          <MonthPills
            period={period}
            occupancy={occupancy}
            today={today}
            onSelectDay={showDay}
          />
        ) : (
          <DayList
            key={viewKey}
            matrix={matrix}
            days={days}
            occupancy={occupancy}
            today={today}
            pickedDay={pickedDay}
            timeZone={TIME_ZONE}
          />
        )}

        {!isReady && (
          <div className="absolute inset-0 flex items-center justify-center bg-white/60">
            <Spinner />
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-4 text-sm text-gray-600">
        {statuses.map((status) => (
          <div key={status} className="flex items-center gap-2">
            <div className={cn('h-4 w-4 rounded', statusColor(status))} />
            <span>{t(`bookings_filter_status_${status}`)}</span>
          </div>
        ))}
      </div>
    </div>
  );
};

export default BookingPeriodCalendar;
