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
const eventList = () => trpcMock.event.list.query;

const HOST_ID = 'host1';
const host = { _id: HOST_ID, roles: ['space-host'] };
const BLOCK_ID = 'e1';

const event = (
  id: string,
  name: string,
  start: string,
  end: string,
  fields: object = { blocksBookingCalendar: true },
) => ({ _id: id, name, slug: id, start, end, createdBy: HOST_ID, ...fields });

const ownBlock = event(
  BLOCK_ID,
  'Closed',
  '2026-12-15T12:00:00.000Z',
  '2026-12-18T00:00:00.000Z',
  { blocksBookingCalendar: true, category: 'booking-block' },
);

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
    eventList().mockResolvedValue([]);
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
    expect(within(tbodies[2]).getByRole('rowheader')).toHaveTextContent(
      'Unassigned',
    );
    fireEvent.click(screen.getByRole('button', { name: /^Garden room/ }));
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
    expect(screen.queryByRole('button', { name: /^Garden room/ })).toBeNull();
    expect(
      screen.getByRole('button', { name: 'Dorm 0/2 booked' }),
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

      expect(
        screen.getByRole('button', {
          name: 'Monday 7 December · No bookings',
        }),
      ).toHaveAttribute('aria-expanded', 'false');
      const folded = screen.getByRole('button', {
        name: '10 December – 20 December · No bookings',
      });
      expect(
        screen.queryByRole('heading', { name: 'Thursday 10 December' }),
      ).toBeNull();

      fireEvent.click(folded);
      const checkout = screen
        .getByRole('heading', { name: 'Thursday 10 December' })
        .closest('li')!;
      expect(within(checkout).getByText('5 of 5 free')).toBeInTheDocument();
      expect(within(checkout).queryByRole('link')).toBeNull();
      expect(
        screen.getByRole('heading', { name: 'Sunday 20 December' }),
      ).toBeInTheDocument();
      expect(
        screen.getByRole('button', {
          name: 'Monday 7 December · No bookings',
        }),
      ).toBeInTheDocument();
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

  describe('with a full dorm and many empty listings', () => {
    const GUESTS: Record<string, string> = {
      g1: 'Maria Fernanda Oliveira',
      g2: 'Jonathan Applebaum-Smythe',
      g3: 'Ana',
      g4: 'Kwame Mensah',
      g5: 'Søren Kierkegaard',
      g6: 'Li Wei',
      g7: 'Priya Ramanathan',
      g8: 'Oluwaseun Adeyemi',
      g9: 'Zoë Hart',
      g10: 'Tomás Ferreira',
      g11: 'Pending Guest',
    };
    const dense = [
      { _id: 'dorm', name: 'Big dorm', private: false, quantity: 3, beds: 3 },
      ...Array.from({ length: 12 }, (_, i) => ({
        _id: `cabin${i + 1}`,
        name: `Cabin ${i + 1}`,
        private: true,
        quantity: 1,
      })),
    ] as unknown as Listing[];
    // Bed numbers run room by room: bed 4 is room 2, bed 1.
    const stays = [
      ['g1', '2026-12-09', '2026-12-14', 1],
      ['g2', '2026-12-10', '2026-12-13', 2],
      ['g3', '2026-12-09', '2026-12-11', 3],
      ['g4', '2026-12-11', '2026-12-14', 3],
      ['g5', '2026-12-10', '2026-12-12', 4],
      ['g6', '2026-12-09', '2026-12-13', 5],
      ['g7', '2026-12-12', '2026-12-14', 6],
      ['g8', '2026-12-09', '2026-12-10', 7],
      ['g9', '2026-12-10', '2026-12-14', 8],
      ['g10', '2026-12-11', '2026-12-13', 9],
    ] as const;
    const bookings = [
      ...stays.map(([guest, start, end, bed], i) => ({
        ...paid(`b${i + 1}`, guest, start, end, [bed], 'dorm'),
        status: i % 3 === 0 ? 'checked-in' : 'paid',
      })),
      {
        ...paid('p1', 'g11', '2026-12-10', '2026-12-12', [1], 'cabin1'),
        status: 'pending',
      },
    ];
    const bedLabel = (bed: number) =>
      `Room ${Math.ceil(bed / 3)}, bed ${((bed - 1) % 3) + 1}`;

    beforeEach(() => {
      inRange().mockImplementation(async ({ statuses }) =>
        bookings.filter((b) => statuses.includes(b.status)),
      );
      userList().mockImplementation(async ({ ids }: { ids: string[] }) =>
        ids.map((id) => ({ _id: id, screenname: GUESTS[id] })),
      );
    });

    it('shows every stay of the open dorm by bed and full guest name', async () => {
      renderWithNextIntl(<BookingPeriodCalendar listings={dense} />);

      const dorm = await screen.findByRole('button', {
        name: 'Big dorm 9/9 booked',
      });
      expect(dorm).toHaveAttribute('aria-expanded', 'true');
      stays.forEach(([guest, , , bed], i) => {
        const status = i % 3 === 0 ? 'Checked in' : 'Paid';
        const bar = screen.getByRole('link', {
          name: `${GUESTS[guest]}, Big dorm · ${bedLabel(bed)}, ${status}`,
        });
        expect(bar).toHaveTextContent(GUESTS[guest]);
        expect(rowOf(bedLabel(bed))).toContainElement(bar);
      });
      expect(screen.queryByText(/more/)).toBeNull();
    });

    it('starts empty listings collapsed and lets a host open one', async () => {
      renderWithNextIntl(<BookingPeriodCalendar listings={dense} />);
      await screen.findByRole('button', { name: 'Big dorm 9/9 booked' });

      for (let i = 1; i <= 12; i++) {
        expect(
          screen.getByRole('button', { name: `Cabin ${i} 0/1 booked` }),
        ).toHaveAttribute('aria-expanded', 'false');
        expect(
          screen.queryByRole('rowheader', { name: `Cabin ${i}` }),
        ).toBeNull();
      }

      const cabin = screen.getByRole('button', { name: 'Cabin 2 0/1 booked' });
      fireEvent.click(cabin);
      expect(cabin).toHaveAttribute('aria-expanded', 'true');
      expect(
        screen.getByRole('rowheader', { name: 'Cabin 2' }),
      ).toBeInTheDocument();
    });

    it('keeps a toggled listing until the period changes', async () => {
      renderWithNextIntl(<BookingPeriodCalendar listings={dense} />);
      const dorm = () =>
        screen.findByRole('button', { name: 'Big dorm 9/9 booked' });

      fireEvent.click(await dorm());
      expect(await dorm()).toHaveAttribute('aria-expanded', 'false');
      expect(screen.queryByRole('link', { name: /Maria/ })).toBeNull();

      fireEvent.change(
        screen.getByRole('combobox', { name: 'Accommodation' }),
        { target: { value: 'dorm' } },
      );
      expect(await dorm()).toHaveAttribute('aria-expanded', 'false');

      fireEvent.click(screen.getByRole('button', { name: 'Next' }));
      await screen.findByText('No bookings');
      fireEvent.click(screen.getByRole('button', { name: 'Previous' }));
      expect(await dorm()).toHaveAttribute('aria-expanded', 'true');
    });

    it('hides listings without stays on request', async () => {
      renderWithNextIntl(<BookingPeriodCalendar listings={dense} />);
      await screen.findByRole('button', { name: 'Big dorm 9/9 booked' });

      const hide = screen.getByRole('button', { name: 'Hide empty' });
      fireEvent.click(hide);
      expect(hide).toHaveAttribute('aria-pressed', 'true');
      expect(screen.queryByRole('button', { name: /^Cabin/ })).toBeNull();
      expect(
        screen.getByRole('button', { name: 'Big dorm 9/9 booked' }),
      ).toBeInTheDocument();

      fireEvent.click(hide);
      expect(screen.getAllByRole('button', { name: /^Cabin/ })).toHaveLength(
        12,
      );
    });

    it('narrows to the picked statuses, counts included, and shows all on request', async () => {
      renderWithNextIntl(<BookingPeriodCalendar listings={dense} />);
      await screen.findByRole('button', { name: 'Big dorm 9/9 booked' });
      expect(inRange()).toHaveBeenLastCalledWith(
        expect.objectContaining({
          statuses: ['paid', 'checked-in', 'checked-out'],
        }),
      );
      expect(screen.queryByRole('link', { name: /Pending Guest/ })).toBeNull();

      const toggle = screen.getByRole('button', { name: 'Status' });
      expect(toggle).toHaveAttribute('aria-expanded', 'false');
      fireEvent.click(toggle);
      expect(toggle).toHaveAttribute('aria-expanded', 'true');
      fireEvent.click(screen.getByLabelText('Paid'));

      expect(
        await screen.findByRole('button', { name: 'Big dorm 4/9 booked' }),
      ).toBeInTheDocument();
      expect(screen.getAllByRole('link')).toHaveLength(4);
      expect(screen.queryByRole('link', { name: /Paid$/ })).toBeNull();

      fireEvent.click(screen.getByRole('button', { name: 'All' }));
      expect(
        await screen.findByRole('link', {
          name: 'Pending Guest, Cabin 1, Pending',
        }),
      ).toBeInTheDocument();
      expect(
        screen.getByRole('button', { name: 'Cabin 1 1/1 booked' }),
      ).toHaveAttribute('aria-expanded', 'true');
      expect(inRange()).toHaveBeenLastCalledWith(
        expect.objectContaining({
          statuses: expect.arrayContaining(['pending', 'cancelled', 'draft']),
        }),
      );
      expect(inRange().mock.lastCall[0].statuses).toHaveLength(13);

      fireEvent.click(screen.getByRole('button', { name: 'Default' }));
      expect(
        await screen.findByRole('button', { name: 'Big dorm 9/9 booked' }),
      ).toBeInTheDocument();
      expect(screen.queryByRole('link', { name: /Pending Guest/ })).toBeNull();
    });

    it('reads nothing when no status is picked', async () => {
      renderWithNextIntl(<BookingPeriodCalendar listings={dense} />);
      await screen.findByRole('button', { name: 'Big dorm 9/9 booked' });
      fireEvent.click(screen.getByRole('button', { name: 'Status' }));
      fireEvent.click(screen.getByLabelText('Paid'));
      fireEvent.click(screen.getByLabelText('Checked in'));
      await screen.findByText('No bookings');
      const calls = inRange().mock.calls.length;

      fireEvent.click(screen.getByLabelText('Checked out'));

      await act(async () => {});
      expect(screen.getByText('No bookings')).toBeInTheDocument();
      expect(screen.queryByRole('status')).toBeNull();
      expect(inRange()).toHaveBeenCalledTimes(calls);
    });

    it('on a phone, folds the empty days around the stays and opens them on tap', async () => {
      setDesktop(false);
      renderWithNextIntl(<BookingPeriodCalendar listings={dense} />);

      const before = await screen.findByRole('button', {
        name: '7 December – 8 December · No bookings',
      });
      const after = screen.getByRole('button', {
        name: '14 December – 20 December · No bookings',
      });
      expect(screen.getAllByRole('heading', { level: 3 })).toHaveLength(5);
      const busiest = screen
        .getByRole('heading', { name: 'Thursday 10 December' })
        .closest('li')!;
      expect(within(busiest).getByText('15 of 21 free')).toBeInTheDocument();
      [
        'Maria Fernanda Oliveira',
        'Jonathan Applebaum-Smythe',
        'Zoë Hart',
      ].forEach((guest) =>
        expect(
          within(busiest).getByRole('link', { name: new RegExp(guest) }),
        ).toBeInTheDocument(),
      );
      expect(within(busiest).getAllByRole('link')[0]).toHaveTextContent(
        'Big dorm · Room 1, bed 1 · Maria Fernanda Oliveira',
      );

      fireEvent.click(after);
      expect(
        screen.getByRole('heading', { name: 'Monday 14 December' }),
      ).toBeInTheDocument();
      expect(
        screen.getByRole('heading', { name: 'Sunday 20 December' }),
      ).toBeInTheDocument();
      expect(before).toBeInTheDocument();
    });
  });

  describe('whole property row', () => {
    const originalConfirm = window.confirm;
    const wholeProperty = () => rowOf('Whole property');

    beforeEach(() => {
      inRange().mockResolvedValue([]);
    });

    afterEach(() => {
      window.confirm = originalConfirm;
    });

    it('greys the days of blocking events only, each under its name', async () => {
      eventList().mockResolvedValue([
        event('e1', 'Festival', '2026-12-09T18:00:00Z', '2026-12-11T16:00:00Z'),
        event(
          'e2',
          'Open day',
          '2026-12-16T10:00:00Z',
          '2026-12-16T18:00:00Z',
          {
            blocksBookingCalendar: false,
          },
        ),
        {},
      ]);
      renderWithNextIntl(<BookingPeriodCalendar listings={listings} />);

      const bar = await screen.findByRole('link', { name: 'Festival' });
      expect(wholeProperty()).toContainElement(bar);
      expect(bar).toHaveAttribute('title', 'Festival');
      expect(bar.closest('td')).toHaveAttribute('colspan', '3');
      expect(screen.queryByText('Open day')).toBeNull();
      expect(eventList()).toHaveBeenCalledWith({
        endAfter: '2026-12-07T00:00:00.000Z',
        limit: 500,
        sortBy: 'start',
      });
    });

    it('offers no action to a user who is not a host', async () => {
      eventList().mockResolvedValue([ownBlock]);
      renderWithNextIntl(
        <BookingPeriodCalendar
          listings={listings}
          user={{ _id: HOST_ID, roles: ['member'] }}
        />,
      );

      expect(await screen.findByText('Closed')).toBeInTheDocument();
      expect(within(wholeProperty()).queryAllByRole('button')).toHaveLength(0);
    });

    it('blocks the picked days as a private blocking event, then reads the row again', async () => {
      const create = trpcMock.event.create.mutate;
      create.mockResolvedValue(ownBlock);
      renderWithNextIntl(
        <BookingPeriodCalendar listings={listings} user={host} />,
      );
      await screen.findByText('No bookings');

      const pick = (date: string) =>
        fireEvent.click(screen.getByRole('button', { name: `Block ${date}` }));
      pick('Thursday 17 December 2026');
      pick('Tuesday 15 December 2026');
      expect(screen.getByLabelText('From')).toHaveValue('2026-12-15');
      expect(screen.getByLabelText('To')).toHaveValue('2026-12-17');
      expect(screen.getByLabelText('Name')).toHaveValue('Closed');

      fireEvent.change(screen.getByLabelText('Name'), {
        target: { value: 'Repairs' },
      });
      eventList().mockResolvedValue([{ ...ownBlock, name: 'Repairs' }]);
      fireEvent.click(screen.getByRole('button', { name: 'Block dates' }));

      const bar = await screen.findByRole('button', {
        name: 'Remove block: Repairs',
      });
      expect(bar.closest('td')).toHaveAttribute('colspan', '3');
      expect(create).toHaveBeenCalledWith({
        name: 'Repairs',
        start: '2026-12-15T12:00:00.000Z',
        end: '2026-12-18T00:00:00.000Z',
        blocksBookingCalendar: true,
        visibility: 'private',
        category: 'booking-block',
      });
      expect(screen.queryByLabelText('Name')).toBeNull();
    });

    it('removes a block the host made once confirmed', async () => {
      const remove = trpcMock.event.remove.mutate;
      remove.mockResolvedValue({ deleted: true });
      eventList().mockResolvedValue([ownBlock]);
      renderWithNextIntl(
        <BookingPeriodCalendar listings={listings} user={host} />,
      );
      const bar = await screen.findByRole('button', {
        name: 'Remove block: Closed',
      });

      window.confirm = jest.fn().mockReturnValue(false);
      fireEvent.click(bar);
      expect(remove).not.toHaveBeenCalled();

      window.confirm = jest.fn().mockReturnValue(true);
      eventList().mockResolvedValue([]);
      fireEvent.click(bar);
      await waitFor(() => expect(screen.queryByText('Closed')).toBeNull());
      expect(remove).toHaveBeenCalledWith({ id: BLOCK_ID });
    });

    it('links to an event it may not delete: a real event, or another host block', async () => {
      eventList().mockResolvedValue([
        { ...ownBlock, createdBy: 'someone-else' },
      ]);
      renderWithNextIntl(
        <BookingPeriodCalendar listings={listings} user={host} />,
      );

      expect(
        await screen.findByRole('link', { name: 'Closed' }),
      ).toHaveAttribute('href', `/events/${BLOCK_ID}`);
      expect(screen.queryByRole('button', { name: /Remove block/ })).toBeNull();
    });
  });
});
