import React from 'react';

import Bookings from '../components/Bookings';

import { fireEvent, screen } from '@testing-library/react';
import { List, fromJS } from 'immutable';

import { renderWithNextIntl } from './utils';

jest.mock('../contexts/auth', () => ({
  useAuth: () => ({ user: { _id: 'host1', roles: ['admin'] } }),
}));

jest.mock('../hooks/useHostNotes', () => ({
  useHostNotes: () => ({ hostNotes: {} }),
}));

jest.mock('../utils/listings', () => ({
  useListings: () => undefined,
  storeListingsByIds: jest.fn(),
}));

jest.mock('../utils/events', () => ({ storeEventsByIds: jest.fn() }));
jest.mock('../utils/community', () => ({ storeVolunteersByIds: jest.fn() }));

jest.mock('../utils/bookings', () => ({
  ...jest.requireActual('../utils/bookings'),
  loadBookingList: jest.fn(),
}));

jest.mock('../utils/users', () => ({
  ...jest.requireActual('../utils/users'),
  loadUsersByIds: jest.fn(),
}));

jest.mock(
  '../components/BookingListPreview/BookingListPreview',
  () =>
    function Card(props: any) {
      return (
        <div data-testid="card">
          {props.booking.get('_id')}:
          {props.isLoadingUsers
            ? 'loading'
            : [
                props.userInfo?.name ?? 'none',
                ...props.guestInfo.map(
                  (guest: any) =>
                    `+${guest.name}${guest.diet ? `(${guest.diet})` : ''}`,
                ),
                ...(props.payerInfo ? [`paid:${props.payerInfo.name}`] : []),
              ].join(' ')}
        </div>
      );
    },
);

const { loadBookingList } = jest.requireMock('../utils/bookings');
const { loadUsersByIds } = jest.requireMock('../utils/users');

// The store's slice the list reads: bookings and their total per query, users per id list.
const store: {
  bookings: Record<string, List<any> | undefined>;
  totals: Record<string, number>;
  failed: Set<string>;
  users: Record<string, List<any> | undefined>;
} = { bookings: {}, totals: {}, failed: new Set(), users: {} };

const keyOf = (filter: any) => JSON.stringify(filter);
const platform = {
  booking: {
    find: (filter: any) => store.bookings[keyOf(filter.query)],
    findCount: (filter: any) => store.totals[keyOf(filter.query)],
    areLoading: (filter: any) =>
      store.failed.has(keyOf(filter.query)) ? false : undefined,
    findOne: (id: string) =>
      Object.values(store.bookings)
        .flatMap((list) => list?.toArray() ?? [])
        .find((b) => b.get('_id') === id),
  },
  user: {
    find: (filter: any) => store.users[keyOf(filter.where._id.$in)],
    areLoading: () => undefined,
  },
  listing: { findOne: () => undefined },
  event: { findOne: () => undefined },
  volunteer: { findOne: () => undefined },
};

jest.mock('../contexts/platform', () => ({
  usePlatform: () => ({ platform }),
}));

const queryA = { hostList: { statuses: ['paid'], page: 1 } };
const queryB = { hostList: { statuses: ['pending'], page: 1 } };

const loadBookings = (query: object, bookings: object[]) => {
  store.bookings[keyOf(query)] = fromJS(bookings);
  store.totals[keyOf(query)] = bookings.length;
};

const renderList = (query: object, props = {}) => {
  const view = renderWithNextIntl(
    <Bookings
      query={query as any}
      page={1}
      setPage={jest.fn()}
      hideExportCsv
      {...props}
    />,
  );
  return {
    ...view,
    show: (next: object, nextProps = {}) =>
      view.rerender(
        <Bookings
          query={next as any}
          page={1}
          setPage={jest.fn()}
          hideExportCsv
          {...props}
          {...nextProps}
        />,
      ),
  };
};

beforeEach(() => {
  jest.clearAllMocks();
  store.bookings = {};
  store.totals = {};
  store.failed = new Set();
  store.users = {};
});

describe('Bookings list', () => {
  it('shows a spinner, not "No bookings", while the first page loads', () => {
    renderList(queryA);

    expect(screen.getAllByRole('status').length).toBeGreaterThan(0);
    expect(screen.queryByText('No bookings')).not.toBeInTheDocument();
    expect(loadBookingList).toHaveBeenCalledWith(platform, queryA);
  });

  it('keeps the last results up, marked busy, while the next query loads', () => {
    loadBookings(queryA, [{ _id: 'b1', createdBy: 'u1' }]);
    const { show } = renderList(queryA);

    show(queryB);

    expect(screen.getByTestId('card')).toHaveTextContent('b1');
    expect(screen.getByRole('heading', { level: 2 })).toHaveTextContent(
      '1 result',
    );
    expect(screen.getAllByRole('status').length).toBeGreaterThan(0);
    expect(document.querySelector('[aria-busy="true"]')).not.toBeNull();
    expect(loadBookingList).toHaveBeenLastCalledWith(platform, queryB);
  });

  it('says the list could not load when the query fails', () => {
    store.failed.add(keyOf(queryA));
    renderList(queryA);

    expect(screen.getByText(/could not be loaded/i)).toBeInTheDocument();
  });

  it('offers to search all bookings when filters leave nothing', () => {
    loadBookings(queryA, []);
    const onSearchAll = jest.fn();
    renderList(queryA, { onSearchAll });

    expect(
      screen.getByText('No results with current filters.'),
    ).toBeInTheDocument();
    fireEvent.click(
      screen.getByRole('button', { name: 'Search all bookings' }),
    );
    expect(onSearchAll).toHaveBeenCalled();
  });

  it('says "No bookings" when nothing is filtered out', () => {
    loadBookings(queryA, []);
    renderList(queryA);

    expect(screen.getByText('No bookings')).toBeInTheDocument();
  });

  it("loads the page's people by id once and names cards from them", () => {
    loadBookings(queryA, [
      { _id: 'b1', createdBy: 'u1', paidBy: 'u2', guests: ['u1', 'u3'] },
      { _id: 'b2', createdBy: 'u3' },
    ]);
    const { show } = renderList(queryA);

    expect(loadUsersByIds).toHaveBeenCalledTimes(1);
    expect(loadUsersByIds).toHaveBeenCalledWith(platform, ['u1', 'u2', 'u3']);
    expect(screen.getAllByTestId('card').map((c) => c.textContent)).toEqual([
      'b1:loading',
      'b2:loading',
    ]);

    store.users[keyOf(['u1', 'u2', 'u3'])] = fromJS([
      { _id: 'u1', screenname: 'Ada' },
      { _id: 'u2', screenname: 'Payer' },
      { _id: 'u3', screenname: 'Cy' },
    ]);
    show(queryA);

    expect(screen.getAllByTestId('card').map((c) => c.textContent)).toEqual([
      'b1:Ada +Cy paid:Payer',
      'b2:Cy',
    ]);
    expect(loadUsersByIds).toHaveBeenCalledTimes(1);
  });

  it('lists a friends booking guests with their own diet, payer apart', () => {
    loadBookings(queryA, [
      {
        _id: 'b1',
        createdBy: 'u1',
        guests: ['u3'],
        isFriendsBooking: true,
      },
      {
        _id: 'b2',
        createdBy: 'u1',
        paidBy: 'u3',
        guests: ['u3'],
        isFriendsBooking: true,
      },
    ]);
    store.users[keyOf(['u1', 'u3'])] = fromJS([
      { _id: 'u1', screenname: 'Ada', preferences: { diet: 'meat' } },
      { _id: 'u3', screenname: 'Cy', preferences: { diet: 'vegan' } },
    ]);
    renderList(queryA);

    expect(screen.getAllByTestId('card').map((c) => c.textContent)).toEqual([
      'b1:Ada +Cy(vegan)',
      'b2:Ada +Cy(vegan) paid:Cy',
    ]);
  });

  it('shows the total from the list query', () => {
    loadBookings(queryA, [{ _id: 'b1' }]);
    store.totals[keyOf(queryA)] = 412;
    renderList(queryA);

    expect(screen.getByRole('heading', { level: 2 })).toHaveTextContent(
      '412 results',
    );
  });
});
