import { useCallback, useMemo, useState } from 'react';

import { BOOKINGS_PER_PAGE } from '../constants';
import { BookingListQuery, useBookingSearch } from '../utils/bookings';
import {
  DEFAULT_HOST_LIST_FILTERS,
  HostListFilters,
  exactBookingId,
  hostListInput,
  todayIn,
} from '../utils/hostBookingList';
import { useConfig } from './useConfig';

// The `/bookings/all` list: its filters, search and page, and the query they make.
export const useHostBookingList = () => {
  const timeZone: string | undefined = useConfig()?.TIME_ZONE;
  const [filters, setFilterState] = useState(DEFAULT_HOST_LIST_FILTERS);
  const [searchTerm, setSearchTerm] = useState('');
  const { search, isSearching } = useBookingSearch(searchTerm);
  // A new search starts on page 1 without a render of the old page first.
  const [paging, setPaging] = useState({ page: 1, search });
  const page = paging.search === search ? paging.page : 1;
  const today = todayIn(timeZone);

  const setPage = useCallback(
    (next: number) => setPaging({ page: next, search }),
    [search],
  );
  const setFilters = useCallback(
    (next: HostListFilters) => {
      setFilterState(next);
      setPaging({ page: 1, search });
    },
    [search],
  );

  const query = useMemo<BookingListQuery>(
    () => ({
      hostList: hostListInput(filters, {
        search,
        page,
        limit: BOOKINGS_PER_PAGE,
        today,
        timeZone,
      }),
    }),
    [filters, search, page, today, timeZone],
  );

  return {
    filters,
    setFilters,
    searchTerm,
    setSearchTerm,
    isSearching,
    isIdSearch: exactBookingId(search) !== null,
    page,
    setPage,
    query,
  };
};
