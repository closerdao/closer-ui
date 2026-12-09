import React from 'react';

import { fireEvent, screen, waitFor, within } from '@testing-library/react';

import { HOST_LIST_STATUS_OPTIONS } from '../../constants/shared.constants';
import { useHostBookingList } from '../../hooks/useHostBookingList';
import { renderWithNextIntl } from '../../test/utils';
import type { BookingListQuery } from '../../utils/bookings';
import BookingsFilter from './index';

jest.mock('../../utils/events', () => {
  const events = require('immutable').fromJS([
    { _id: 'e1', name: 'Gathering' },
  ]);
  return { useEvents: () => events };
});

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
        'pending-refund',
        'checked-in',
        'checked-out',
      ],
      limit: 36,
      sortBy: '-created',
      page: 1,
    });
    expect(screen.getByText('Status: 7 of 11')).toBeInTheDocument();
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
    fireEvent.click(screen.getByLabelText('Volunteering'));
    fireEvent.change(screen.getByLabelText('Check-in'), {
      target: { value: 'checked-in' },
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

    const boxes = within(
      screen.getByRole('group', { name: 'Status' }),
    ).getAllByRole('checkbox');
    expect(boxes).toHaveLength(HOST_LIST_STATUS_OPTIONS.length);
    expect(screen.queryByLabelText('Checked-in')).not.toBeInTheDocument();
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

  it('sends several picked types', () => {
    const { last, openFilters } = renderFilter();
    openFilters();

    fireEvent.click(screen.getByLabelText('Stay'));
    fireEvent.click(screen.getByLabelText('Residency'));

    expect(last().types).toEqual(['stay', 'residency']);
    expect(last()).not.toHaveProperty('type');
    expect(screen.getByText('Type: Stay, Residency')).toBeInTheDocument();

    fireEvent.click(screen.getByLabelText('Stay'));
    expect(last().types).toEqual(['residency']);
  });

  it('offers the event picker while events are picked, dropping it after', () => {
    const { last, openFilters } = renderFilter();
    openFilters();
    expect(screen.queryByLabelText('Event name')).not.toBeInTheDocument();

    fireEvent.click(screen.getByLabelText('Event'));
    fireEvent.change(screen.getByLabelText('Event name'), {
      target: { value: 'e1' },
    });
    expect(last()).toMatchObject({ types: ['event'], eventId: 'e1' });
    expect(screen.getByText('Event: Gathering')).toBeInTheDocument();

    fireEvent.click(screen.getByLabelText('Event'));
    expect(screen.queryByLabelText('Event name')).not.toBeInTheDocument();
    expect(last()).not.toHaveProperty('eventId');
  });

  it('filters on check-in and shows it as a chip', () => {
    const { last, openFilters } = renderFilter();
    openFilters();

    fireEvent.change(screen.getByLabelText('Check-in'), {
      target: { value: 'not-checked-in' },
    });
    expect(last().presence).toBe('not-checked-in');

    fireEvent.click(
      screen.getByRole('button', { name: 'Remove filter Not checked in' }),
    );
    expect(last()).not.toHaveProperty('presence');
    expect(screen.getByLabelText('Check-in')).toHaveValue('any');
  });

  it('removes a filter from its chip and clears all from the link', () => {
    const { last, openFilters } = renderFilter();
    openFilters();
    fireEvent.click(screen.getByLabelText('Stay'));
    expect(last().types).toEqual(['stay']);

    fireEvent.click(
      screen.getByRole('button', { name: /remove filter type/i }),
    );
    expect(last()).not.toHaveProperty('types');

    fireEvent.click(screen.getByLabelText('Volunteering'));
    fireEvent.change(screen.getByLabelText('Check-in'), {
      target: { value: 'checked-out' },
    });
    fireEvent.click(screen.getByRole('button', { name: /select dates/i }));
    fireEvent.click(within(screen.getByRole('grid')).getByText('15'));
    expect(last()).toHaveProperty('staying');

    fireEvent.click(screen.getByRole('button', { name: 'Clear all' }));
    expect(last()).not.toHaveProperty('statuses');
    expect(last()).not.toHaveProperty('types');
    expect(last()).not.toHaveProperty('presence');
    expect(last()).not.toHaveProperty('staying');
    expect(
      screen.queryByRole('button', { name: 'Clear all' }),
    ).not.toBeInTheDocument();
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

  it('sends a single staying day as calendar days', () => {
    const { last } = renderFilter();
    fireEvent.click(screen.getByRole('button', { name: /select dates/i }));

    fireEvent.click(within(screen.getByRole('grid')).getByText('15'));

    expect(last().staying).toEqual({
      from: expect.stringMatching(/^\d{4}-\d{2}-15$/),
      to: last().staying?.from,
    });
    expect(last()).not.toHaveProperty('startBefore');
    expect(last()).not.toHaveProperty('endAfter');
    expect(last().sortBy).toBe('start');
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
