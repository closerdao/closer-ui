import React from 'react';

import { fireEvent, screen, waitFor, within } from '@testing-library/react';

import { HOST_LIST_STATUS_OPTIONS } from '../../constants/shared.constants';
import { useHostBookingList } from '../../hooks/useHostBookingList';
import { renderWithNextIntl } from '../../test/utils';
import type { BookingListQuery } from '../../utils/bookings';
import BookingsFilter from './index';

const ID = '6a1f00c2b3d4e5f60718293a';

const Harness = ({ onQuery }: { onQuery: (q: BookingListQuery) => void }) => {
  const list = useHostBookingList();
  onQuery(list.query);
  return (
    <BookingsFilter
      filters={list.filters}
      onChange={list.setFilters}
      searchTerm={list.searchTerm}
      onSearchTermChange={list.setSearchTerm}
      isSearching={list.isSearching}
      isIdSearch={list.isIdSearch}
    />
  );
};

const renderFilter = () => {
  const queries: BookingListQuery[] = [];
  renderWithNextIntl(<Harness onQuery={(q) => queries.push(q)} />);
  const last = () => {
    const query = queries[queries.length - 1];
    if (!('hostList' in query)) throw new Error('not a host list');
    return query.hostList ?? {};
  };
  const type = (value: string) =>
    fireEvent.change(screen.getByRole('searchbox'), { target: { value } });
  const openFilters = () =>
    fireEvent.click(screen.getByRole('button', { name: /filters/i }));
  return { queries, last, type, openFilters };
};

describe('BookingsFilter', () => {
  it('starts on the default statuses, newest first', () => {
    const { last } = renderFilter();

    expect(last()).toEqual({
      statuses: [
        'pending',
        'pending-payment',
        'confirmed',
        'paid',
        'tokens-staked',
        'credits-paid',
        'checked-in',
        'checked-out',
        'pending-refund',
      ],
      limit: 36,
      sortBy: '-created',
      page: 1,
    });
    expect(screen.getByText('Status: 9 of 13')).toBeInTheDocument();
  });

  it('shows a single clear button in the search box', () => {
    const { type } = renderFilter();
    type('Ana');

    expect(screen.getByRole('searchbox')).toHaveAttribute('type', 'text');
  });

  it('waits for the typing to stop, then sends the term trimmed', async () => {
    const { queries, last, type } = renderFilter();

    type('A');
    type('An');
    type(' Ana ');

    await waitFor(() => expect(last().search).toBe('Ana'));
    const searched = queries
      .map((q) => ('hostList' in q ? q.hostList?.search : undefined))
      .filter(Boolean);
    expect(new Set(searched)).toEqual(new Set(['Ana']));
  });

  it('looks up an exact booking id with every filter dropped', async () => {
    const { last, type, openFilters } = renderFilter();
    openFilters();
    fireEvent.change(screen.getByLabelText(/type/i), {
      target: { value: 'volunteer' },
    });

    type(ID);

    await waitFor(() =>
      expect(last()).toEqual({ search: ID, limit: 36, page: 1 }),
    );
    expect(screen.getByText(/filters and dates don't apply/i)).toBeVisible();
    expect(screen.queryByText(/^Status:/)).not.toBeInTheDocument();
  });

  it('offers every status as a checkbox, cancelled off by default', () => {
    const { openFilters } = renderFilter();
    openFilters();

    const boxes = screen.getAllByRole('checkbox');
    expect(boxes).toHaveLength(HOST_LIST_STATUS_OPTIONS.length);
    expect(screen.getByLabelText('Cancelled')).not.toBeChecked();
    expect(screen.getByLabelText('Pending payment')).toBeChecked();
  });

  it('sends several picked statuses', () => {
    const { last, openFilters } = renderFilter();
    openFilters();

    fireEvent.click(screen.getByLabelText('Cancelled'));
    fireEvent.click(screen.getByLabelText('Paid'));

    expect(last().statuses).toContain('cancelled');
    expect(last().statuses).not.toContain('paid');
  });

  it('drops the status clause once every status is picked', () => {
    const { last, openFilters } = renderFilter();
    openFilters();

    fireEvent.click(screen.getByRole('button', { name: 'All' }));

    expect(last()).not.toHaveProperty('statuses');
    expect(screen.queryByText(/^Status:/)).not.toBeInTheDocument();
  });

  it('removes a filter from its chip and clears all from the link', () => {
    const { last, openFilters } = renderFilter();
    openFilters();
    fireEvent.change(screen.getByLabelText(/type/i), {
      target: { value: 'stay' },
    });
    expect(last().type).toBe('stay');

    fireEvent.click(
      screen.getByRole('button', { name: /remove filter type/i }),
    );
    expect(last()).not.toHaveProperty('type');

    fireEvent.click(screen.getByRole('button', { name: 'Clear all' }));
    expect(last()).not.toHaveProperty('statuses');
  });

  it('sorts with a direction', () => {
    const { last } = renderFilter();

    fireEvent.click(screen.getByRole('button', { name: 'Arrival' }));
    expect(last().sortBy).toBe('start');

    fireEvent.click(screen.getByRole('button', { name: 'Ascending' }));
    expect(last().sortBy).toBe('-start');
  });

  it('lists upcoming stays first without a date range', () => {
    const { last } = renderFilter();

    fireEvent.click(screen.getByRole('button', { name: 'Upcoming' }));

    expect(last().sortBy).toBe('start');
    expect(last().endAfter).toEqual(expect.any(String));
  });

  it('picks a single day and links the sort to the date mode', () => {
    const { last } = renderFilter();
    fireEvent.click(screen.getByRole('button', { name: /select dates/i }));

    fireEvent.click(screen.getByRole('button', { name: 'Arriving' }));
    const grid = screen.getByRole('grid');
    fireEvent.click(within(grid).getByText('15'));

    expect(last().sortBy).toBe('start');
    expect(last().startAfter).toEqual(expect.any(String));
    expect(last().startBefore).toEqual(expect.any(String));
    const span =
      new Date(last().startBefore as string).getTime() -
      new Date(last().startAfter as string).getTime();
    expect(span).toBe(24 * 60 * 60 * 1000 - 1);

    fireEvent.click(screen.getByRole('button', { name: 'Departing' }));
    expect(last().sortBy).toBe('end');
    expect(last()).toHaveProperty('endAfter');
    expect(last()).not.toHaveProperty('startAfter');
  });
});

describe('status filter options', () => {
  it.each(['en', 'pl', 'pt'])('have a %s label for every status', (locale) => {
    const messages = require(`../../locales/base-${locale}.json`);
    HOST_LIST_STATUS_OPTIONS.forEach((status: string) =>
      expect(messages[`bookings_filter_status_${status}`]).toBeTruthy(),
    );
  });
});
