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
] as unknown as Listing[];

// Lisbon runs on UTC in winter.
const range = (first: string, last: string) =>
  expect.objectContaining({
    startBefore: `${last}T23:59:59.999Z`,
    endAfter: `${first}T00:00:00.000Z`,
  });

const inRange = () => trpcMock.booking.inRange.query;
const userList = () => trpcMock.user.list.query;

const paid = (id: string, guest: string, start: string, end: string) => ({
  _id: id,
  listing: 'l1',
  createdBy: guest,
  status: 'paid',
  start,
  end,
});

describe('BookingPeriodCalendar', () => {
  beforeEach(() => {
    // Sunday 13 Dec in Lisbon, already Monday in Asia.
    jest.useFakeTimers({
      now: new Date('2026-12-13T23:30:00Z'),
      advanceTimers: true,
    });
    userList().mockResolvedValue([{ _id: 'u1', screenname: 'Ana' }]);
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('fetches the current month once, then one period per click', async () => {
    inRange().mockResolvedValue([]);
    renderWithNextIntl(<BookingPeriodCalendar listings={listings} />);

    await screen.findByText('No bookings');
    expect(inRange()).toHaveBeenCalledTimes(1);
    expect(inRange()).toHaveBeenLastCalledWith(
      range('2026-12-01', '2026-12-31'),
    );

    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    await waitFor(() => expect(inRange()).toHaveBeenCalledTimes(2));
    expect(inRange()).toHaveBeenLastCalledWith(
      range('2027-01-01', '2027-01-31'),
    );

    fireEvent.click(screen.getByRole('button', { name: 'Week' }));
    await waitFor(() => expect(inRange()).toHaveBeenCalledTimes(3));
    expect(inRange()).toHaveBeenLastCalledWith(
      range('2026-12-28', '2027-01-03'),
    );

    fireEvent.click(screen.getByRole('button', { name: 'Previous' }));
    await waitFor(() => expect(inRange()).toHaveBeenCalledTimes(4));
    expect(inRange()).toHaveBeenLastCalledWith(
      range('2026-12-21', '2026-12-27'),
    );

    fireEvent.click(screen.getByRole('button', { name: 'Today' }));
    await waitFor(() => expect(inRange()).toHaveBeenCalledTimes(5));
    expect(inRange()).toHaveBeenLastCalledWith(
      range('2026-12-07', '2026-12-13'),
    );

    await screen.findByText('No bookings');
    expect(inRange()).toHaveBeenCalledTimes(5);
  });

  it('shows a loader, not "No bookings", while a period loads', async () => {
    inRange().mockReturnValue(new Promise(() => {}));
    renderWithNextIntl(<BookingPeriodCalendar listings={listings} />);

    expect(screen.getByRole('status')).toBeInTheDocument();
    expect(screen.queryByText('No bookings')).not.toBeInTheDocument();
  });

  it('ignores a response for a period no longer on screen', async () => {
    let answerDecember: (value: unknown) => void = () => {};
    inRange()
      .mockReturnValueOnce(new Promise((resolve) => (answerDecember = resolve)))
      .mockResolvedValueOnce([]);
    renderWithNextIntl(<BookingPeriodCalendar listings={listings} />);

    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    await screen.findByText('No bookings');

    await act(async () => {
      answerDecember([
        paid('b1', 'u1', '2026-12-08T12:00:00Z', '2026-12-10T12:00:00Z'),
      ]);
    });
    expect(screen.getByText('No bookings')).toBeInTheDocument();
    expect(screen.queryByText('Ana')).not.toBeInTheDocument();
  });

  it('links each booking to its stay, with guest and room', async () => {
    inRange().mockResolvedValue([
      {
        _id: 'b1',
        listing: 'l1',
        createdBy: 'u1',
        status: 'paid',
        roomOrBedNumbers: [2],
        start: '2026-12-08T12:00:00Z',
        end: '2026-12-10T12:00:00Z',
      },
      {
        _id: 'b2',
        listing: 'not-listed',
        createdBy: 'u1',
        status: 'paid',
        start: '2026-12-08T12:00:00Z',
        end: '2026-12-08T12:00:00Z',
      },
    ]);
    renderWithNextIntl(<BookingPeriodCalendar listings={listings} />);

    const chips = await screen.findAllByRole('link', { name: /Ana/ });
    expect(chips).toHaveLength(3);
    chips.forEach((chip) => {
      expect(chip).toHaveAttribute('href', '/stay/b1');
      expect(chip).toHaveTextContent('Ana · Garden room 2 (Paid)');
    });
    expect(userList()).toHaveBeenCalledWith(
      expect.objectContaining({ ids: ['u1'] }),
    );
  });

  it('highlights the village today, not the browser one', async () => {
    inRange().mockResolvedValue([]);
    renderWithNextIntl(<BookingPeriodCalendar listings={listings} />);

    const day = await screen.findByRole('button', {
      name: 'Show the week of 13 December 2026',
    });
    expect(day.parentElement).toHaveClass('bg-blue-50');
  });

  it('names every guest of a period with more than 200 of them', async () => {
    const guests = Array.from({ length: 250 }, (_, i) => `u${i}`);
    inRange().mockResolvedValue(
      guests.map((guest, i) =>
        paid(`b${i}`, guest, '2026-12-08T12:00:00Z', '2026-12-08T13:00:00Z'),
      ),
    );
    userList().mockImplementation(
      async ({ ids, limit }: { ids: string[]; limit?: number }) =>
        ids
          .slice(0, limit)
          .map((id) => ({ _id: id, screenname: `Guest ${id}` })),
    );
    renderWithNextIntl(<BookingPeriodCalendar listings={listings} />);
    fireEvent.click(screen.getByRole('button', { name: 'Week' }));

    expect(
      await screen.findAllByRole('link', { name: /^Guest u/ }),
    ).toHaveLength(250);
    expect(screen.queryByRole('link', { name: /^Guest ·/ })).toBeNull();
  });

  it('still shows bookings when their guests cannot be read', async () => {
    inRange().mockResolvedValue([
      paid('b1', 'u1', '2026-12-08T12:00:00Z', '2026-12-08T13:00:00Z'),
    ]);
    userList().mockRejectedValue(new Error('down'));
    renderWithNextIntl(<BookingPeriodCalendar listings={listings} />);

    expect(
      await screen.findByRole('link', { name: /^Guest · Garden room/ }),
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

    expect(await screen.findByText(/Listings are down/)).toBeInTheDocument();
    expect(screen.queryByText('No bookings')).not.toBeInTheDocument();
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('keeps a stay in its slot and names the day of "+N more"', async () => {
    inRange().mockResolvedValue([
      paid('d', 'u1', '2026-12-08T12:00:00Z', '2026-12-09T12:00:00Z'),
      paid('a', 'u1', '2026-12-08T12:00:00Z', '2026-12-10T12:00:00Z'),
      paid('c', 'u1', '2026-12-09T12:00:00Z', '2026-12-10T12:00:00Z'),
      paid('b', 'u1', '2026-12-08T12:00:00Z', '2026-12-10T12:00:00Z'),
    ]);
    renderWithNextIntl(<BookingPeriodCalendar listings={listings} />);

    const cell = (date: string) =>
      screen.getByRole('button', { name: `Show the week of ${date}` })
        .parentElement!;
    const order = (date: string) =>
      within(cell(date))
        .queryAllByRole('link')
        .map((link) => link.getAttribute('href'));

    await screen.findAllByRole('link', { name: /Ana/ });
    expect(order('8 December 2026')).toEqual(['/stay/a', '/stay/b', '/stay/d']);
    expect(order('9 December 2026')).toEqual(['/stay/a', '/stay/b', '/stay/d']);
    expect(order('10 December 2026')).toEqual([
      '/stay/a',
      '/stay/b',
      '/stay/c',
    ]);
    expect(
      within(cell('9 December 2026')).getByRole('button', {
        name: '+1 more: Show the week of 9 December 2026',
      }),
    ).toBeInTheDocument();
  });
});
