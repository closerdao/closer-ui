import { useEffect, useState } from 'react';

import dayjs from 'dayjs';
import { useTranslations } from 'next-intl';

import { useConfig } from '../../hooks/useConfig';
import type { StaySearchListing } from '../../types/durationDiscount';
import { getLocalTimeAvailability } from '../../utils/booking.helpers';
import { priceFormat } from '../../utils/helpers';
import { checkStayListingAvailability } from '../../utils/stays.api';
import DateTimePicker from '../DateTimePicker';
import Button from '../ui/Button';

interface Props {
  listing: StaySearchListing;
  adults: number;
  isCreating: boolean;
  onReserve: (dates: { start: string; end: string }) => void;
}

const hasTime = (date: unknown): date is string =>
  typeof date === 'string' && date.includes(' ');

const StayHourlyPicker = ({
  listing,
  adults,
  isCreating,
  onReserve,
}: Props) => {
  const t = useTranslations();
  const { TIME_ZONE } = useConfig() || {};
  // Platform-local 'YYYY-MM-DD' or 'YYYY-MM-DD HH:mm', as stay.create reads them.
  const [start, setStart] = useState<string | null>(null);
  const [end, setEnd] = useState<string | null>(null);
  // null while the day's hours load.
  const [hours, setHours] = useState<
    { hour: string; isAvailable: boolean }[] | null
  >(null);
  const [loadError, setLoadError] = useState(false);
  const day = start ? dayjs(start).format('YYYY-MM-DD') : null;

  useEffect(() => {
    if (!day) return;
    let cancelled = false;
    setHours(null);
    setLoadError(false);
    checkStayListingAvailability(listing._id, {
      start: `${day} 00:00`,
      end: `${day} 23:00`,
      adults,
    })
      .then(({ availability }) => {
        if (cancelled) return;
        const now = dayjs().tz(TIME_ZONE).format('YYYY-MM-DD HH:mm');
        setHours(
          getLocalTimeAvailability(availability, TIME_ZONE, day).map((slot) =>
            `${day} ${slot.hour}` < now
              ? { ...slot, isAvailable: false }
              : slot,
          ),
        );
      })
      .catch(() => {
        if (cancelled) return;
        setHours([]);
        setLoadError(true);
      });
    return () => {
      cancelled = true;
    };
  }, [listing._id, day, adults, TIME_ZONE]);

  const duration =
    hasTime(start) && hasTime(end)
      ? dayjs.tz(end, TIME_ZONE).diff(dayjs.tz(start, TIME_ZONE), 'hour')
      : 0;
  const rate = listing.fiatHourlyPrice;

  return (
    <div className="flex flex-col gap-4">
      {/* Keyed by day so the hour grid drops a selection from another day. */}
      <DateTimePicker
        key={day || ''}
        priceDuration="hour"
        hideSelectionSummary
        setStartDate={setStart as any}
        setEndDate={setEnd as any}
        savedStartDate={start}
        savedEndDate={end}
        defaultMonth={day ? new Date(day) : undefined}
        blockedDateRanges={[{ before: new Date() }] as any}
        hourAvailability={hours ?? []}
      />
      {loadError && (
        <p role="alert" className="text-sm text-red-600">
          {t('stay_create_hourly_load_error')}
        </p>
      )}
      {!loadError && hours && !hours.some((slot) => slot.isAvailable) && (
        <p className="text-sm text-gray-600">
          {t('stay_create_hourly_no_hours')}
        </p>
      )}
      {duration > 0 && rate && (
        <p className="text-sm text-gray-900">
          <span className="font-semibold tabular-nums">
            {priceFormat(duration * rate.val, rate.cur)}
          </span>{' '}
          {t('stay_create_listing_for_hours', { hours: duration })}
        </p>
      )}
      <Button
        onClick={() =>
          hasTime(start) && hasTime(end) && onReserve({ start, end })
        }
        isLoading={isCreating}
        isEnabled={duration > 0 && !isCreating}
        className="min-h-[44px]"
      >
        {t('stay_create_reserve_button')}
      </Button>
    </div>
  );
};

export default StayHourlyPicker;
