import { useEffect, useMemo, useState } from 'react';

import dayjs from 'dayjs';
import { ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react';
import { useTranslations } from 'next-intl';

import { useBlockingEvents } from '../../hooks/useBlockingEvents';
import { useBookingsInPeriod } from '../../hooks/useBookingsInPeriod';
import { useConfig } from '../../hooks/useConfig';
import { useMediaQuery } from '../../hooks/useMediaQuery';
import { Listing } from '../../types';
import { canSeeAllBookings } from '../../utils/booking.helpers';
import {
  CALENDAR_BLOCK_CATEGORY,
  CALENDAR_DEFAULT_STATUSES,
  CALENDAR_STATUS_OPTIONS,
  CalendarBlock,
  CalendarMode,
  CalendarPeriod,
  DayKey,
  blockInstants,
  blockLanes,
  blockedDays,
  buildCalendarMatrix,
  dailyOccupancy,
  getPeriod,
  periodDays,
  shiftAnchor,
  toDayKey,
} from '../../utils/bookingCalendar.helpers';
import { cn } from '../../utils/cn';
import { parseMessageFromError } from '../../utils/common';
import { throwApiError, trpc } from '../../utils/trpc';
import StatusFilter from '../BookingsFilter/StatusFilter';
import { ErrorMessage, Spinner } from '../ui';
import DayList, { dayElementId } from './DayList';
import MonthPills from './MonthPills';
import RoomMatrix from './RoomMatrix';
import { CalendarBooking, statusColor } from './shared';

const FIELD = 'rounded-full border border-gray-300 bg-white px-3 py-1 text-sm';

const BookingPeriodCalendar = ({
  listings,
  listingsError,
  user,
}: {
  listings: Listing[] | undefined;
  listingsError?: unknown;
  // Who may close and reopen dates; without one the whole-property row is read only.
  user?: { _id: string; roles?: string[] } | null;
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
  const {
    events: blockingEvents,
    error: blockingError,
    reload: reloadBlocks,
  } = useBlockingEvents(period, TIME_ZONE);
  const canBlock = canSeeAllBookings(user);
  const [selection, setSelection] = useState<CalendarPeriod>();
  const [blockName, setBlockName] = useState('');
  const [isSavingBlock, setIsSavingBlock] = useState(false);
  const [blockError, setBlockError] = useState<unknown>();
  const error = listingsError ?? bookingsError;
  const blocksError = blockingError ?? blockError;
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

  const blocks = useMemo(
    () =>
      blockingEvents.map((event): CalendarBlock => ({
        id: event._id,
        name: event.name,
        slug: event.slug,
        start: event.start,
        end: event.end,
        // The API lets an admin delete any event, anyone else only their own.
        removable:
          canBlock &&
          event.category === CALENDAR_BLOCK_CATEGORY &&
          (Boolean(user?.roles?.includes('admin')) ||
            event.createdBy === user?._id),
      })),
    [blockingEvents, canBlock, user],
  );
  const lanesOfBlocks = useMemo(
    () => blockLanes(blocks, period, TIME_ZONE),
    [blocks, period, TIME_ZONE],
  );

  // One day opens the range; a second day closes it, a third starts over.
  const pickDay = (day: DayKey) => {
    if (!selection) setBlockName(t('booking_calendar_block_default_name'));
    setBlockError(undefined);
    setSelection(
      selection && selection.start === selection.end
        ? {
            start: day < selection.start ? day : selection.start,
            end: day < selection.start ? selection.start : day,
          }
        : { start: day, end: day },
    );
  };

  const changeBlocks = async (change: () => Promise<unknown>) => {
    setIsSavingBlock(true);
    setBlockError(undefined);
    try {
      await change();
      setSelection(undefined);
      reloadBlocks();
    } catch (changeError) {
      setBlockError(changeError);
    } finally {
      setIsSavingBlock(false);
    }
  };

  const saveBlock = () => {
    if (!selection || selection.end < selection.start) return;
    return changeBlocks(() =>
      trpc.event.create
        .mutate({
          name: blockName.trim(),
          ...blockInstants(selection, TIME_ZONE),
          blocksBookingCalendar: true,
          // Closed dates are not an event to advertise.
          visibility: 'private',
          category: CALENDAR_BLOCK_CATEGORY,
        })
        .catch(throwApiError),
    );
  };

  const removeBlock = (block: CalendarBlock) => {
    if (
      !window.confirm(
        t('booking_calendar_remove_block_confirm', { name: block.name }),
      )
    )
      return;
    return changeBlocks(async () => {
      const { deleted } = await trpc.event.remove
        .mutate({ id: block.id })
        .catch(throwApiError);
      if (!deleted) throw new Error(t('booking_calendar_remove_block_failed'));
    });
  };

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
      {blocksError ? (
        <ErrorMessage error={parseMessageFromError(blocksError)} />
      ) : null}

      {canBlock && isDesktop && !selection && (
        <p className="text-sm text-gray-600">
          {t('booking_calendar_block_hint')}
        </p>
      )}
      {canBlock && selection && (
        <form
          aria-label={t('booking_calendar_block_dates')}
          onSubmit={(event) => {
            event.preventDefault();
            saveBlock();
          }}
          className="flex flex-wrap items-end gap-3 rounded-lg border border-gray-200 bg-white p-3 text-sm"
        >
          <label className="flex flex-col gap-1">
            {t('booking_calendar_block_from')}
            <input
              type="date"
              required
              value={selection.start}
              max={selection.end}
              onChange={(event) =>
                setSelection({ ...selection, start: event.target.value })
              }
              className={FIELD}
            />
          </label>
          <label className="flex flex-col gap-1">
            {t('booking_calendar_block_to')}
            <input
              type="date"
              required
              value={selection.end}
              min={selection.start}
              onChange={(event) =>
                setSelection({ ...selection, end: event.target.value })
              }
              className={FIELD}
            />
          </label>
          <label className="flex min-w-0 flex-1 flex-col gap-1">
            {t('booking_calendar_block_name')}
            <input
              type="text"
              required
              value={blockName}
              onChange={(event) => setBlockName(event.target.value)}
              className={FIELD}
            />
          </label>
          <button
            type="submit"
            disabled={isSavingBlock || !blockName.trim()}
            className="rounded-full bg-accent px-3 py-1 text-sm text-white disabled:opacity-50"
          >
            {t('booking_calendar_block_dates')}
          </button>
          <button
            type="button"
            onClick={() => setSelection(undefined)}
            className="rounded-full border border-gray-300 px-3 py-1 text-sm hover:bg-gray-50"
          >
            {t('generic_cancel')}
          </button>
        </form>
      )}
      {!isDesktop && lanesOfBlocks.length > 0 && (
        <section
          aria-labelledby="booking-calendar-whole-property"
          className="rounded-lg border border-gray-200 bg-gray-50 p-3 text-sm"
        >
          <h3 id="booking-calendar-whole-property" className="font-semibold">
            {t('booking_calendar_whole_property')}
          </h3>
          <ul>
            {lanesOfBlocks.flat().map(({ booking: block }) => {
              const closed = blockedDays(block, TIME_ZONE);
              return (
                <li key={block.id}>
                  {`${block.name} · ${dayjs(closed.start).format('D MMM')} – ${dayjs(closed.end).format('D MMM YYYY')}`}
                </li>
              );
            })}
          </ul>
        </section>
      )}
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
            blockLanes={lanesOfBlocks}
            selection={selection}
            onPickDay={canBlock ? pickDay : undefined}
            onRemoveBlock={canBlock ? removeBlock : undefined}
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
