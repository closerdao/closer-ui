import React from 'react';

import { act, renderHook, waitFor } from '@testing-library/react';

import { ConfigProvider } from '../../contexts/config';
import { DEFAULT_HOST_LIST_FILTERS } from '../../utils/hostBookingList';
import { useHostBookingList } from '../useHostBookingList';

const wrapper = ({ children }: { children: React.ReactNode }) => (
  <ConfigProvider config={{ TIME_ZONE: 'Europe/Lisbon' } as any}>
    {children}
  </ConfigProvider>
);

const render = () => renderHook(() => useHostBookingList(), { wrapper });
const hostList = (result: ReturnType<typeof render>['result']) =>
  (result.current.query as { hostList: Record<string, unknown> }).hostList;

describe('useHostBookingList', () => {
  it('goes back to page 1 when the filters change', () => {
    const { result } = render();
    act(() => result.current.setPage(3));
    expect(hostList(result).page).toBe(3);

    act(() =>
      result.current.setFilters({
        ...DEFAULT_HOST_LIST_FILTERS,
        types: ['stay'],
      }),
    );

    expect(hostList(result)).toMatchObject({ page: 1, types: ['stay'] });
  });

  it('goes back to page 1 for a new search, never asking the old page of it', async () => {
    const { result } = render();
    act(() => result.current.setPage(3));
    const pages: unknown[] = [];

    act(() => result.current.setSearchTerm('ana'));
    await waitFor(() => {
      pages.push(hostList(result).search && hostList(result).page);
      expect(hostList(result).search).toBe('ana');
    });

    expect(hostList(result).page).toBe(1);
    expect(pages.filter(Boolean)).not.toContain(3);
  });

  it('flags an exact booking id search', async () => {
    const { result } = render();

    act(() => result.current.setSearchTerm('6a1f00c2b3d4e5f60718293a'));

    await waitFor(() => expect(result.current.isIdSearch).toBe(true));
  });
});
