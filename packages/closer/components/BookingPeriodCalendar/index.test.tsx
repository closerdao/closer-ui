import React from 'react';

import {
  act,
  fireEvent,
  screen,
  waitFor,
  within,
} from '@testing-library/react';

import { trpcMock } from '../../test/trpcMock';
import { renderWithNextIntl } from '../../test/utils';
import { Listing } from '../../types';
import BookingPeriodCalendar from './index';

jest.mock('../../utils/trpc', () =>
  require('../../test/trpcMock').mockTrpcModule(),
);
jest.mock('../../hooks/useConfig', () => ({
  useConfig: () => ({ TIME_ZONE: 'Europe/Lisbon' }),
}));

const listings = [
  { _id: 'l1', name: 'Garden room', private: true, quantity: 3, beds: 1 },
  { _id: 'l2', name: 'Dorm', private: false, quantity: 1, beds: 2 },
] as unknown as Listing[];

// Lisbon runs on UTC in winter.
const range = (first: string, last: string) =>
  expect.objectContaining({
    startBefore: `${last}T23:59:59.999Z`,
    endAfter: `${first}T00:00:00.000Z`,
  });

const inRange = () => trpcMock.booking.inRange.query;
const userList = () => trpcMock.user.list.query;

const paid = (
  id: string,
  guest: string,
  start: string,
  end: string,
  roomOrBedNumbers?: number[],
  listing = 'l1',
) => ({
  _id: id,
  listing,
  createdBy: guest,
  status: 'paid',
  roomOrBedNumbers,
  start: `${start}T12:00:00Z`,
  end: `${end}T12:00:00Z`,
});

const originalMatchMedia = window.matchMedia;
const originalScrollIntoView = Element.prototype.scrollIntoView;

const setDesktop = (desktop: boolean) => {
  window.matchMedia = jest.fn().mockImplementation((query: string) => ({
    matches: desktop,
    media: query,
    addEventListener: jest.fn(),
    removeEventListener: jest.fn(),
  }));
};

const rowOf = (name: string) =>
  screen.getByRole('rowheader', { name }).closest('tr')!;

describe('BookingPeriodCalendar', () => {
  beforeEach(() => {
    // Sunday 13 Dec in Lisbon.
    jest.useFakeTimers({
      now: new Date('2026-12-13T23:30:00Z'),
      advanceTimers: true,
    });
    userList().mockResolvedValue([{ _id: 'u1', screenname: 'Ana' }]);
    setDesktop(true);
  });

  afterEach(() => {
    jest.useRealTimers();
    window.matchMedia = originalMatchMedia;
    Element.prototype.scrollIntoView = originalScrollIntoView;
  });

  it('fetches the current two weeks once, then one period per click', async () => {
    inRange().mockResolvedValue([]);
    renderWithNextIntl(<BookingPeriodCalendar listings={listings} />);
    const showsAfter = async (button: string, first: string, last: string) => {
      fireEvent.click(screen.getByRole('button', { name: button }));
      await screen.findByText('No bookings');
      expect(inRange()).toHaveBeenLastCalledWith(range(first, last));
    };

    await screen.findByText('No bookings');
    expect(inRange()).toHaveBeenLastCalledWith(
      range('2026-12-07', '2026-12-20'),
    );
    await showsAfter('Next', '2026-12-21', '2027-01-03');
    await showsAfter('Month', '2026-12-01', '2026-12-31');
    await showsAfter('Previous', '2026-11-01', '2026-11-30');
    await showsAfter('Today', '2026-12-01', '2026-12-31');
    expect(inRange()).toHaveBeenCalledTimes(5);
  });

  it('shows a loader, not "No bookings", while a period loads', async () => {
    inRange().mockReturnValue(new Promise(() => {}));
    renderWithNextIntl(<BookingPeriodCalendar listings={listings} />);

    expect(screen.getByRole('status')).toBeInTheDocument();
    expect(screen.queryByText('No bookings')).not.toBeInTheDocument();
  });

  it('ignores a response for a period no longer on screen', async () => {
    let answerFirst: (value: unknown) => void = () => {};
    inRange()
      .mockReturnValueOnce(new Promise((resolve) => (answerFirst = resolve)))
      .mockResolvedValueOnce([]);
    renderWithNextIntl(<BookingPeriodCalendar listings={listings} />);

    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    await screen.findByText('No bookings');

    await act(async () => {
      answerFirst([paid('b1', 'u1', '2026-12-21', '2026-12-23', [1])]);
    });
    expect(screen.getByText('No bookings')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Ana/ })).toBeNull();
  });

  it('draws a stay as one bar over its nights in its room row', async () => {
    inRange().mockResolvedValue([
      paid('b1', 'u1', '2026-12-08', '2026-12-11', [2]),
    ]);
    renderWithNextIntl(<BookingPeriodCalendar listings={listings} />);

    const bar = await screen.findByRole('link', {
      name: 'Ana, Garden room 2, Paid',
    });
    expect(bar).toHaveAttribute('href', '/stay/b1');
    expect(bar).toHaveTextContent('Ana');
    expect(bar.closest('td')).toHaveAttribute('colspan', '3');
    expect(rowOf('Garden room 2')).toContainElement(bar);
    expect(screen.getAllByRole('link', { name: /Ana/ })).toHaveLength(1);
    expect(userList()).toHaveBeenCalledWith(
      expect.objectContaining({ ids: ['u1'] }),
    );
  });

  it('names shared beds by number and leaves free beds empty', async () => {
    inRange().mockResolvedValue([
      paid('b1', 'u1', '2026-12-08', '2026-12-09', [2], 'l2'),
    ]);
    renderWithNextIntl(<BookingPeriodCalendar listings={listings} />);

    const bar = await screen.findByRole('link', {
      name: 'Ana, Dorm · Bed 2, Paid',
    });
    expect(rowOf('Bed 2')).toContainElement(bar);
    expect(within(rowOf('Bed 1')).queryByRole('link')).toBeNull();
    expect(within(rowOf('Bed 1')).getAllByRole('cell')).toHaveLength(14);
  });

  it('lists a stay without a room under Unassigned, never in a room row', async () => {
    inRange().mockResolvedValue([
      paid('b1', 'u1', '2026-12-08', '2026-12-10'),
      paid('b2', 'u1', '2026-12-08', '2026-12-10', [7]),
    ]);
    renderWithNextIntl(<BookingPeriodCalendar listings={listings} />);

    const bars = await screen.findAllByRole('link', {
      name: 'Ana, Garden room · Unassigned, Paid',
    });
    expect(bars.map((b) => b.getAttribute('href'))).toEqual([
      '/stay/b1',
      '/stay/b2',
    ]);
    const tbodies = screen.getAllByRole('rowgroup');
    expect(within(tbodies[1]).getByRole('rowheader')).toHaveTextContent(
      'Unassigned',
    );
    ['Garden room 1', 'Garden room 2', 'Garden room 3'].forEach((room) =>
      expect(within(rowOf(room)).queryByRole('link')).toBeNull(),
    );
  });

  it('lists a stay of an unknown listing under Unassigned unless a listing is picked', async () => {
    inRange().mockResolvedValue([
      paid('b1', 'u1', '2026-12-08', '2026-12-09', [1], 'not-listed'),
    ]);
    renderWithNextIntl(<BookingPeriodCalendar listings={listings} />);

    const bar = await screen.findByRole('link', {
      name: 'Ana, Unassigned, Paid',
    });
    expect(bar).toHaveAttribute('href', '/stay/b1');

    fireEvent.change(screen.getByRole('combobox', { name: 'Accommodation' }), {
      target: { value: 'l1' },
    });
    expect(screen.queryByRole('link', { name: /Ana/ })).toBeNull();
  });

  it('marks the village today, not the browser one', async () => {
    // Monday 13 Jul in Lisbon (UTC+1), still Sunday 12 Jul in UTC.
    jest.setSystemTime(new Date('2026-07-12T23:30:00Z'));
    inRange().mockResolvedValue([]);
    renderWithNextIntl(<BookingPeriodCalendar listings={listings} />);

    await screen.findByText('No bookings');
    expect(inRange()).toHaveBeenLastCalledWith(
      expect.objectContaining({
        startBefore: '2026-07-26T22:59:59.999Z',
        endAfter: '2026-07-12T23:00:00.000Z',
      }),
    );
    const today = screen
      .getAllByRole('columnheader')
      .find((th) => th.getAttribute('aria-current') === 'date');
    expect(today).toHaveTextContent('13');
  });

  it('narrows the rows to one listing without fetching again', async () => {
    inRange().mockResolvedValue([
      paid('b1', 'u1', '2026-12-08', '2026-12-10', [1]),
    ]);
    renderWithNextIntl(<BookingPeriodCalendar listings={listings} />);
    await screen.findByRole('link', { name: /Ana/ });

    fireEvent.change(screen.getByRole('combobox', { name: 'Accommodation' }), {
      target: { value: 'l2' },
    });

    expect(screen.queryByRole('link', { name: /Ana/ })).toBeNull();
    expect(
      screen.queryByRole('rowheader', { name: 'Garden room 1' }),
    ).toBeNull();
    expect(
      screen.getByRole('rowheader', { name: 'Bed 1' }),
    ).toBeInTheDocument();
    expect(inRange()).toHaveBeenCalledTimes(1);
  });

  it('names every guest of a period with more than 200 of them', async () => {
    const guests = Array.from({ length: 250 }, (_, i) => `u${i}`);
    inRange().mockResolvedValue(
      guests.map((guest, i) =>
        paid(`b${i}`, guest, '2026-12-08', '2026-12-09'),
      ),
    );
    userList().mockImplementation(
      async ({ ids, limit }: { ids: string[]; limit?: number }) =>
        ids
          .slice(0, limit)
          .map((id) => ({ _id: id, screenname: `Guest ${id}` })),
    );
    renderWithNextIntl(<BookingPeriodCalendar listings={listings} />);

    expect(
      await screen.findAllByRole('link', { name: /^Guest u/ }),
    ).toHaveLength(250);
    expect(screen.queryByRole('link', { name: /^Guest,/ })).toBeNull();
  });

  it('still shows bookings when their guests cannot be read', async () => {
    inRange().mockResolvedValue([
      paid('b1', 'u1', '2026-12-08', '2026-12-09', [1]),
    ]);
    userList().mockRejectedValue(new Error('down'));
    renderWithNextIntl(<BookingPeriodCalendar listings={listings} />);

    expect(
      await screen.findByRole('link', { name: 'Guest, Garden room 1, Paid' }),
    ).toHaveAttribute('href', '/stay/b1');
  });

  it('shows the error, not "No bookings", when bookings cannot be read', async () => {
    inRange().mockRejectedValue(new Error('Bookings are down'));
    renderWithNextIntl(<BookingPeriodCalendar listings={listings} />);

    expect(await screen.findByText(/Bookings are down/)).toBeInTheDocument();
    expect(screen.queryByText('No bookings')).not.toBeInTheDocument();
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('shows the error, not "No bookings", when listings cannot be read', async () => {
    inRange().mockResolvedValue([]);
    renderWithNextIntl(
      <BookingPeriodCalendar
        listings={undefined}
        listingsError={new Error('Listings are down')}
      />,
    );
    await act(async () => {});

    expect(screen.getByText(/Listings are down/)).toBeInTheDocument();
    expect(screen.queryByText('No bookings')).not.toBeInTheDocument();
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  describe('on a phone', () => {
    beforeEach(() => setDesktop(false));

    it('lists each day room first, with free beds and unassigned stays on top', async () => {
      inRange().mockResolvedValue([
        paid('b1', 'u1', '2026-12-08', '2026-12-10', [2]),
        paid('b2', 'u1', '2026-12-08', '2026-12-09'),
      ]);
      renderWithNextIntl(<BookingPeriodCalendar listings={listings} />);

      const unassigned = await screen.findByRole('region', {
        name: 'Unassigned',
      });
      expect(within(unassigned).getByRole('link')).toHaveTextContent(
        'Garden room · Ana',
      );
      expect(
        within(unassigned).getByText('8 December – 9 December'),
      ).toBeInTheDocument();

      const day = screen
        .getByRole('heading', { name: 'Tuesday 8 December' })
        .closest('li')!;
      expect(within(day).getByText('3 of 5 free')).toBeInTheDocument();
      expect(within(day).getByRole('link')).toHaveTextContent(
        'Garden room 2 · Ana',
      );
      expect(within(day).getByRole('link')).toHaveAttribute('href', '/stay/b1');

      const checkout = screen
        .getByRole('heading', { name: 'Thursday 10 December' })
        .closest('li')!;
      expect(within(checkout).getByText('5 of 5 free')).toBeInTheDocument();
      expect(within(checkout).queryByRole('link')).toBeNull();
    });

    it('shows month occupancy and opens the list at a tapped day', async () => {
      const scrollIntoView = jest.fn();
      Element.prototype.scrollIntoView = scrollIntoView;
      inRange().mockResolvedValue([
        paid('b1', 'u1', '2026-12-28', '2026-12-30', [1, 2, 3]),
      ]);
      renderWithNextIntl(<BookingPeriodCalendar listings={listings} />);
      fireEvent.click(screen.getByRole('button', { name: 'Month' }));

      const day = await screen.findByRole('button', {
        name: '28 December 2026: 3 of 5 booked',
      });
      expect(day).toHaveTextContent('3/5');

      fireEvent.click(day);
      await waitFor(() =>
        expect(inRange()).toHaveBeenLastCalledWith(
          range('2026-12-28', '2027-01-10'),
        ),
      );
      const heading = await screen.findByRole('heading', {
        name: 'Monday 28 December',
      });
      await waitFor(() => expect(scrollIntoView).toHaveBeenCalled());
      expect(scrollIntoView.mock.contexts[0]).toBe(heading.closest('li'));
    });
  });
});
