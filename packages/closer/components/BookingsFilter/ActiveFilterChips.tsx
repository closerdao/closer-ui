import { X } from 'lucide-react';
import { useTranslations } from 'next-intl';

import {
  BOOKING_TYPE_OPTIONS,
  HOST_LIST_STATUS_OPTIONS,
} from '../../constants';
import {
  HostListFilters,
  clearedFilters,
  formatDayRange,
  isEveryStatus,
} from '../../utils/hostBookingList';

interface Props {
  filters: HostListFilters;
  onChange: (filters: HostListFilters) => void;
}

const ActiveFilterChips = ({ filters, onChange }: Props) => {
  const t = useTranslations();

  const chips = [
    !isEveryStatus(filters.statuses) && {
      key: 'status',
      label: t('bookings_chip_status', {
        count: filters.statuses.length,
        total: HOST_LIST_STATUS_OPTIONS.length,
      }),
      clear: () =>
        onChange({ ...filters, statuses: [...HOST_LIST_STATUS_OPTIONS] }),
    },
    filters.dateRange && {
      key: 'dates',
      label: `${t(`bookings_date_mode_${filters.dateMode}`)} ${formatDayRange(
        filters.dateRange,
      )}`,
      clear: () => onChange({ ...filters, dateRange: null }),
    },
    filters.type && {
      key: 'type',
      label: t('bookings_chip_type', {
        type:
          BOOKING_TYPE_OPTIONS.find((option) => option.value === filters.type)
            ?.label ?? filters.type,
      }),
      clear: () => onChange({ ...filters, type: null, event: null }),
    },
    filters.event && {
      key: 'event',
      label: t('bookings_chip_event', { name: filters.event.name }),
      clear: () => onChange({ ...filters, event: null }),
    },
  ].filter((chip): chip is { key: string; label: string; clear: () => void } =>
    Boolean(chip),
  );

  if (chips.length === 0) return null;

  return (
    <div className="mt-2 flex flex-wrap items-center gap-1.5">
      {chips.map((chip) => (
        <span
          key={chip.key}
          className="inline-flex items-center gap-1 rounded-full border border-accent/40 bg-accent/5 py-0.5 pl-2.5 pr-1 text-xs text-accent"
        >
          {chip.label}
          <button
            type="button"
            onClick={chip.clear}
            aria-label={t('bookings_chip_remove', { filter: chip.label })}
            className="rounded-full p-0.5 hover:bg-accent/10"
          >
            <X className="h-3 w-3" />
          </button>
        </span>
      ))}
      <button
        type="button"
        onClick={() => onChange(clearedFilters(filters))}
        className="px-1.5 text-xs text-gray-500 underline hover:text-gray-700"
      >
        {t('bookings_clear_all_filters')}
      </button>
    </div>
  );
};

export default ActiveFilterChips;
