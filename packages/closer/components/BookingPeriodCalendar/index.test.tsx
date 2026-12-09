import React from 'react';

import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import dayjs from 'dayjs';

import { trpcMock } from '../../test/trpcMock';
import { renderWithNextIntl } from '../../test/utils';
import { Listing } from '../../types';
import { fetchUsersByIds } from '../../utils/village.utils';
import BookingPeriodCalendar from './index';

jest.mock('../../utils/trpc', () =>
  require('../../test/trpcMock').mockTrpcModule(),
);
jest.mock('../../utils/village.utils', () => ({ fetchUsersByIds: jest.fn() }));

const listings = [
  { _id: 'l1', name: 'Garden room', private: true, quantity: 3, beds: 1 },
] as unknown as Listing[];

const range = (first: string, last: string) =>
  expect.objectContaining({
    startBefore: dayjs(last).endOf('day').toISOString(),
    endAfter: dayjs(first).startOf('day').toISOString(),
  });

const inRange = () => trpcMock.booking.inRange.query;

describe('BookingPeriodCalendar', () => {
  beforeEach(() => {
    jest.useFakeTimers({
      now: new Date('2026-12-09T12:00:00'),
      advanceTimers: true,
    });
    (fetchUsersByIds as jest.Mock).mockResolvedValue([
      { _id: 'u1', screenname: 'Ana' },
    ]);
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
        {
          _id: 'b1',
          listing: 'l1',
          createdBy: 'u1',
          status: 'paid',
          start: '2026-12-08T12:00:00',
          end: '2026-12-10T12:00:00',
        },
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
        start: dayjs('2026-12-08T12:00:00').toISOString(),
        end: dayjs('2026-12-10T12:00:00').toISOString(),
      },
      {
        _id: 'b2',
        listing: 'not-listed',
        createdBy: 'u1',
        status: 'paid',
        start: dayjs('2026-12-08T12:00:00').toISOString(),
        end: dayjs('2026-12-08T12:00:00').toISOString(),
      },
    ]);
    renderWithNextIntl(<BookingPeriodCalendar listings={listings} />);

    const chips = await screen.findAllByRole('link', { name: /Ana/ });
    expect(chips).toHaveLength(3);
    chips.forEach((chip) => {
      expect(chip).toHaveAttribute('href', '/stay/b1');
      expect(chip).toHaveTextContent('Ana · Garden room 2');
    });
    expect(fetchUsersByIds).toHaveBeenCalledWith(['u1']);
  });
});
