import { useTranslations } from 'next-intl';

import { STATUS_COLOR } from '../../constants';
import type {
  CalendarStay,
  CalendarUnit,
  UnitListing,
} from '../../utils/bookingCalendar.helpers';
import { cn } from '../../utils/cn';
import { BOOKING_STATUS_BADGE_SURFACE } from '../BookingStatusTag';

export type CalendarBooking = CalendarStay & {
  status: string;
  guestName: string;
};

const STATUS_COLORS: Record<string, string> = {
  paid: 'bg-green-500',
  'checked-in': 'bg-blue-500',
  'checked-out': 'bg-gray-400',
};

export const statusColor = (status: string) =>
  STATUS_COLORS[status] ||
  BOOKING_STATUS_BADGE_SURFACE[STATUS_COLOR[status]] ||
  'bg-gray-500';

type Translate = ReturnType<typeof useTranslations>;

// The room or bed within its listing, as a row of that listing names it.
export const unitName = (
  listing: UnitListing,
  unit: CalendarUnit,
  t: Translate,
) => {
  const several = Number(listing.quantity) > 1;
  if (listing.private)
    return several ? `${listing.name} ${unit.room}` : listing.name;
  return several
    ? t('booking_calendar_room_bed', { room: unit.room, bed: unit.bed })
    : t('booking_calendar_bed', { bed: unit.bed });
};

// The room or bed on its own, listing included.
export const unitLabel = (
  listing: UnitListing,
  unit: CalendarUnit,
  t: Translate,
) =>
  listing.private
    ? unitName(listing, unit, t)
    : `${listing.name} · ${unitName(listing, unit, t)}`;

export const stayLabel = (
  booking: CalendarBooking,
  unit: string,
  t: Translate,
) =>
  t('booking_calendar_stay_label', {
    guest: booking.guestName,
    unit,
    status: t(`bookings_filter_status_${booking.status}`),
  });

export const StatusDot = ({ status }: { status: string }) => {
  const t = useTranslations();
  return (
    <>
      <span
        aria-hidden="true"
        className={cn(
          'inline-block h-2 w-2 shrink-0 rounded-full',
          statusColor(status),
        )}
      />
      <span className="sr-only">{t(`bookings_filter_status_${status}`)}</span>
    </>
  );
};
