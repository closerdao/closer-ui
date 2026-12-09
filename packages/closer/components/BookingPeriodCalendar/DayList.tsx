import dayjs from 'dayjs';
import { useTranslations } from 'next-intl';

import {
  CalendarMatrix,
  DayKey,
  DayOccupancy,
  UnitListing,
  dayEntries,
  toDayKey,
} from '../../utils/bookingCalendar.helpers';
import { cn } from '../../utils/cn';
import { CalendarBooking, StatusDot, unitLabel } from './shared';

export const dayElementId = (day: DayKey) => `booking-calendar-day-${day}`;

const StayLink = ({
  booking,
  unit,
}: {
  booking: CalendarBooking;
  unit: string;
}) => (
  <a
    href={`/stay/${booking.id}`}
    target="_blank"
    rel="noopener noreferrer"
    className="flex items-center gap-2 py-1 text-sm hover:underline"
  >
    <StatusDot status={booking.status} />
    <span className="min-w-0 truncate">
      {unit && (
        <>
          <strong>{unit}</strong> ·{' '}
        </>
      )}
      {booking.guestName}
    </span>
  </a>
);

const DayList = ({
  matrix,
  days,
  occupancy,
  today,
  timeZone,
}: {
  matrix: CalendarMatrix<CalendarBooking, UnitListing>;
  days: DayKey[];
  occupancy: DayOccupancy[];
  today: DayKey;
  timeZone: string | undefined;
}) => {
  const t = useTranslations();
  const listingsById = new Map(
    matrix.groups.map((g) => [g.listing._id, g.listing]),
  );
  const dateOf = (date: Date | string) =>
    dayjs(toDayKey(date, timeZone)).format('D MMMM');

  return (
    <div className="flex flex-col gap-3">
      {matrix.unassigned.length > 0 && (
        <section
          aria-labelledby="booking-calendar-unassigned"
          className="rounded-lg border border-yellow-300 bg-yellow-50 p-3"
        >
          <h3
            id="booking-calendar-unassigned"
            className="text-sm font-semibold"
          >
            {t('booking_calendar_unassigned')}
          </h3>
          <ul>
            {matrix.unassigned.map(({ booking }) => (
              <li key={booking.id}>
                <StayLink
                  booking={booking}
                  unit={listingsById.get(booking.listing)?.name ?? ''}
                />
                <p className="pl-4 text-xs text-gray-600">
                  {dateOf(booking.start)} – {dateOf(booking.end)}
                </p>
              </li>
            ))}
          </ul>
        </section>
      )}

      <ol className="flex flex-col rounded-lg border border-gray-200 bg-white">
        {days.map((day, index) => {
          const { booked, total } = occupancy[index];
          return (
            <li
              key={day}
              id={dayElementId(day)}
              aria-current={day === today ? 'date' : undefined}
              className={cn(
                'scroll-mt-4 border-b border-gray-100 p-3 last:border-b-0',
                day === today && 'bg-blue-50',
              )}
            >
              <div className="flex items-baseline justify-between gap-2">
                <h3 className="text-sm font-semibold">
                  {dayjs(day).format('dddd D MMMM')}
                </h3>
                <span className="text-xs text-gray-600">
                  {t('booking_calendar_free_beds', {
                    free: total - booked,
                    total,
                  })}
                </span>
              </div>
              <ul>
                {dayEntries(matrix, index).map(({ listing, unit, booking }) => (
                  <li key={`${listing._id}-${unit.number}-${booking.id}`}>
                    <StayLink
                      booking={booking}
                      unit={unitLabel(listing, unit, t)}
                    />
                  </li>
                ))}
              </ul>
            </li>
          );
        })}
      </ol>
    </div>
  );
};

export default DayList;
