import { useEffect, useRef, useState } from 'react';

import {
  ArrowDown,
  ArrowUp,
  Calendar,
  ChevronDown,
  Filter,
  X,
} from 'lucide-react';
import { useTranslations } from 'next-intl';

import {
  HOST_LIST_DEFAULT_STATUSES,
  HOST_LIST_STATUS_OPTIONS,
} from '../../constants';
import { useEvents } from '../../utils/events';
import {
  DateMode,
  DayRange,
  HOST_BOOKING_TYPES,
  HostBookingType,
  HostListFilters,
  PRESENCE_OPTIONS,
  Presence,
  SortKey,
  formatDayRange,
  isEveryStatus,
  sortForMode,
} from '../../utils/hostBookingList';
import BookingsSearchBar from '../BookingsSearchBar';
import Checkbox from '../ui/Checkbox';
import ActiveFilterChips from './ActiveFilterChips';
import DateRangeFilter from './DateRangeFilter';

const loadTime = new Date();

const upcomingEventsFilter = { where: { end: { $gt: loadTime } } };

const SORT_KEYS: { key: SortKey; label: string }[] = [
  { key: 'created', label: 'booking_requests_sort_created' },
  { key: 'upcoming', label: 'booking_requests_sort_upcoming' },
  { key: 'start', label: 'booking_requests_arrival_date' },
  { key: 'end', label: 'booking_requests_departure_date' },
];

interface Props {
  filters: HostListFilters;
  onChange: (filters: HostListFilters) => void;
  searchTerm: string;
  onSearchTermChange: (term: string) => void;
  isSearching: boolean;
  isIdSearch: boolean;
}

const BookingsFilter = ({
  filters,
  onChange,
  searchTerm,
  onSearchTermChange,
  isSearching,
  isIdSearch,
}: Props) => {
  const t = useTranslations();

  const [showFilters, setShowFilters] = useState(false);
  const [showDatePicker, setShowDatePicker] = useState(false);
  const datePickerRef = useRef<HTMLDivElement>(null);
  const filtersRef = useRef<HTMLDivElement>(null);

  const events = useEvents(upcomingEventsFilter);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (
        datePickerRef.current &&
        !datePickerRef.current.contains(event.target as Node)
      ) {
        setShowDatePicker(false);
      }
      if (
        filtersRef.current &&
        !filtersRef.current.contains(event.target as Node)
      ) {
        setShowFilters(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const setMode = (dateMode: DateMode) =>
    onChange({
      ...filters,
      dateMode,
      ...(filters.dateRange && { sort: sortForMode(dateMode) }),
    });

  const setRange = (dateRange: DayRange | null) =>
    onChange({
      ...filters,
      dateRange,
      ...(dateRange &&
        !filters.dateRange && {
          sort: sortForMode(filters.dateMode),
        }),
    });

  const toggleStatus = (status: string) =>
    onChange({
      ...filters,
      statuses: filters.statuses.includes(status)
        ? filters.statuses.filter((picked) => picked !== status)
        : [...filters.statuses, status],
    });

  const toggleType = (type: HostBookingType) =>
    onChange({
      ...filters,
      ...(filters.types.includes(type)
        ? {
            types: filters.types.filter((picked) => picked !== type),
            ...(type === 'event' && { event: null }),
          }
        : { types: [...filters.types, type] }),
    });

  const setSortKey = (key: SortKey) =>
    onChange({
      ...filters,
      sort: {
        key,
        direction:
          key === filters.sort.key
            ? filters.sort.direction
            : key === 'created'
              ? 'desc'
              : 'asc',
      },
    });

  const toggleDirection = () =>
    onChange({
      ...filters,
      sort: {
        ...filters.sort,
        direction: filters.sort.direction === 'asc' ? 'desc' : 'asc',
      },
    });

  const filterCount = [
    !isEveryStatus(filters.statuses),
    filters.types.length > 0,
    filters.presence !== null,
    filters.event !== null,
  ].filter(Boolean).length;

  return (
    <section className="bg-white rounded-lg border border-gray-200 p-2">
      <div className="flex flex-wrap gap-1.5 items-center">
        <BookingsSearchBar
          value={searchTerm}
          onChange={onSearchTermChange}
          isSearching={isSearching}
          placeholder={t('bookings_host_search_placeholder')}
          className="flex-1 min-w-[200px]"
        />

        <div ref={datePickerRef} className="relative">
          <button
            type="button"
            onClick={() => setShowDatePicker(!showDatePicker)}
            className={`flex items-center gap-2 px-3 py-2 text-sm border rounded-lg transition-colors ${
              filters.dateRange
                ? 'border-accent bg-accent/5 text-accent'
                : 'border-gray-200 text-gray-600 hover:bg-gray-50'
            }`}
          >
            <Calendar className="w-4 h-4" />
            {filters.dateRange
              ? `${t(`bookings_date_mode_${filters.dateMode}`)} ${formatDayRange(filters.dateRange)}`
              : t('bookings_select_dates_button')}
          </button>
          {showDatePicker && (
            <>
              <div
                className="md:hidden fixed inset-0 bg-black/50 z-40"
                onClick={() => setShowDatePicker(false)}
              />
              <div className="fixed inset-4 z-50 bg-white rounded-lg shadow-xl flex flex-col md:absolute md:inset-auto md:z-20 md:right-0 md:top-full md:mt-1 md:shadow-lg md:border md:border-gray-200">
                <div className="flex items-center justify-between p-4 border-b md:hidden">
                  <span className="font-medium">
                    {t('bookings_select_dates_button')}
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowDatePicker(false)}
                    aria-label={t('generic_done')}
                    className="p-1 hover:bg-gray-100 rounded"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
                <div className="flex-1 overflow-auto p-4">
                  <DateRangeFilter
                    mode={filters.dateMode}
                    range={filters.dateRange}
                    onModeChange={setMode}
                    onRangeChange={setRange}
                  />
                </div>
              </div>
            </>
          )}
        </div>

        <div ref={filtersRef} className="relative">
          <button
            type="button"
            onClick={() => setShowFilters(!showFilters)}
            className={`flex items-center gap-2 px-3 py-2 text-sm border rounded-lg transition-colors ${
              filterCount > 0
                ? 'border-accent bg-accent/5 text-accent'
                : 'border-gray-200 text-gray-600 hover:bg-gray-50'
            }`}
          >
            <Filter className="w-4 h-4" />
            {t('booking_requests_filters')}
            {filterCount > 0 && (
              <span className="bg-accent text-white text-xs px-1.5 py-0.5 rounded-full">
                {filterCount}
              </span>
            )}
            <ChevronDown
              className={`w-4 h-4 transition-transform ${showFilters ? 'rotate-180' : ''}`}
            />
          </button>
          {showFilters && (
            <div className="absolute z-20 right-0 top-full mt-1 bg-white shadow-lg rounded-lg border border-gray-200 p-4 min-w-[280px]">
              <div className="space-y-4">
                <fieldset aria-label={t('booking_card_status')}>
                  <div className="mb-1 flex items-center justify-between gap-2">
                    <span className="text-sm font-medium text-gray-700">
                      {t('booking_card_status')}
                    </span>
                    <div className="flex gap-2 text-xs">
                      <button
                        type="button"
                        className="text-gray-500 underline hover:text-gray-700"
                        onClick={() =>
                          onChange({
                            ...filters,
                            statuses: [...HOST_LIST_STATUS_OPTIONS],
                          })
                        }
                      >
                        {t('bookings_filter_status_all')}
                      </button>
                      <button
                        type="button"
                        className="text-gray-500 underline hover:text-gray-700"
                        onClick={() =>
                          onChange({
                            ...filters,
                            statuses: [...HOST_LIST_DEFAULT_STATUSES],
                          })
                        }
                      >
                        {t('bookings_filter_status_default')}
                      </button>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-x-3">
                    {HOST_LIST_STATUS_OPTIONS.map((status) => (
                      <Checkbox
                        key={status}
                        id={`bookings-status-${status}`}
                        className="mb-0"
                        isChecked={filters.statuses.includes(status)}
                        onChange={() => toggleStatus(status)}
                      >
                        <span className="text-sm">
                          {t(`bookings_filter_status_${status}`)}
                        </span>
                      </Checkbox>
                    ))}
                  </div>
                </fieldset>

                <fieldset aria-label={t('booking_requests_type')}>
                  <span className="mb-1 block text-sm font-medium text-gray-700">
                    {t('booking_requests_type')}
                  </span>
                  <div className="grid grid-cols-2 gap-x-3">
                    {HOST_BOOKING_TYPES.map((type) => (
                      <Checkbox
                        key={type}
                        id={`bookings-type-${type}`}
                        className="mb-0"
                        isChecked={filters.types.includes(type)}
                        onChange={() => toggleType(type)}
                      >
                        <span className="text-sm">
                          {t(`bookings_filter_type_${type}`)}
                        </span>
                      </Checkbox>
                    ))}
                  </div>
                </fieldset>

                <div>
                  <label
                    htmlFor="bookings-presence"
                    className="block text-sm font-medium text-gray-700 mb-1"
                  >
                    {t('bookings_filter_presence')}
                  </label>
                  <select
                    id="bookings-presence"
                    value={filters.presence ?? 'any'}
                    onChange={(e) =>
                      onChange({
                        ...filters,
                        presence:
                          e.target.value === 'any'
                            ? null
                            : (e.target.value as Presence),
                      })
                    }
                    className="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-accent/20"
                  >
                    <option value="any">
                      {t('bookings_filter_presence_any')}
                    </option>
                    {PRESENCE_OPTIONS.map((presence) => (
                      <option key={presence} value={presence}>
                        {t(`bookings_filter_presence_${presence}`)}
                      </option>
                    ))}
                  </select>
                </div>

                {events && filters.types.includes('event') && (
                  <div>
                    <label
                      htmlFor="bookings-event"
                      className="block text-sm font-medium text-gray-700 mb-1"
                    >
                      {t('booking_requests_event_name')}
                    </label>
                    <select
                      id="bookings-event"
                      value={filters.event?.id ?? 'any'}
                      onChange={(e) => {
                        const selected = events.find(
                          (ev: any) => ev.get('_id') === e.target.value,
                        );
                        onChange({
                          ...filters,
                          event: selected
                            ? {
                                id: selected.get('_id'),
                                name: selected.get('name'),
                              }
                            : null,
                        });
                      }}
                      className="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-accent/20"
                    >
                      <option value="any">Any</option>
                      {events.map((event: any) => (
                        <option key={event.get('_id')} value={event.get('_id')}>
                          {event.get('name')}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        <div className="flex items-center gap-1 ml-auto">
          <span className="text-xs text-gray-500 mr-1">
            {t('booking_requests_sort_by')}:
          </span>
          {SORT_KEYS.map((option) => (
            <button
              key={option.key}
              type="button"
              aria-pressed={filters.sort.key === option.key}
              onClick={() => setSortKey(option.key)}
              className={`px-2 py-1 text-xs rounded transition-colors ${
                filters.sort.key === option.key
                  ? 'bg-accent text-white'
                  : 'text-gray-600 hover:bg-gray-100'
              }`}
            >
              {t(option.label)}
            </button>
          ))}
          {filters.sort.key !== 'upcoming' && (
            <button
              type="button"
              onClick={toggleDirection}
              aria-label={
                filters.sort.direction === 'asc'
                  ? t('booking_requests_sort_ascending')
                  : t('booking_requests_sort_descending')
              }
              title={
                filters.sort.direction === 'asc'
                  ? t('booking_requests_sort_ascending')
                  : t('booking_requests_sort_descending')
              }
              className="p-1 rounded text-gray-600 hover:bg-gray-100"
            >
              {filters.sort.direction === 'asc' ? (
                <ArrowUp className="w-3.5 h-3.5" />
              ) : (
                <ArrowDown className="w-3.5 h-3.5" />
              )}
            </button>
          )}
        </div>
      </div>
      {isIdSearch ? (
        <p className="mt-2 text-xs text-gray-500">
          {t('bookings_id_search_ignores_filters')}
        </p>
      ) : (
        <ActiveFilterChips filters={filters} onChange={onChange} />
      )}
    </section>
  );
};

export default BookingsFilter;
