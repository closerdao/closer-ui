import React from 'react';

import { act, fireEvent, render, screen } from '@testing-library/react';

import StaySearchBar from './StaySearchBar';

jest.mock('next-intl', () => ({
  useTranslations: () => (key: string, values?: Record<string, unknown>) => {
    if (key === 'bookings_dates_nights_selected') {
      return `${values?.count} nights`;
    }
    return key;
  },
  useFormatter: () => ({ number: String }),
}));

let mockUser: { roles: string[] } | null = null;
jest.mock('../contexts/auth', () => ({
  useAuth: () => ({ user: mockUser }),
}));

jest.mock('../configCached', () => ({
  __esModule: true,
  default: {
    'booking-rules': {
      enabled: true,
      elements: [],
      arrivalBlockedWeekdays: ['saturday'],
    },
  },
}));

describe('StaySearchBar', () => {
  it('counts nights by calendar date when arrival and departure times differ', () => {
    render(
      <StaySearchBar
        bookingSettings={null}
        initialStart="2026-09-08T15:00:00.000"
        initialEnd="2026-10-06T12:00:00.000"
        onSearch={jest.fn()}
      />,
    );

    expect(
      screen.getByRole('button', {
        name: /Sep 8 – Oct 6 · 28 nights/i,
      }),
    ).toBeInTheDocument();
  });

  it("keeps an event's first day open, and closes its other closed days", () => {
    const dayCells = (forcedArrivalDay?: string, skipArrivalBlocks = false) => {
      const view = render(
        <StaySearchBar
          bookingSettings={null}
          initialStart="2030-04-15"
          initialEnd="2030-04-17"
          eventStartDate="2030-04-13"
          eventEndDate="2030-04-21"
          canSelectDates
          forcedArrivalDay={forcedArrivalDay}
          skipArrivalBlocks={skipArrivalBlocks}
          onSearch={jest.fn()}
        />,
      );
      fireEvent.click(screen.getByRole('button', { name: /2 nights/i }));
      const cell = (name: string) =>
        screen.getAllByRole('gridcell', { name: new RegExp(`^${name}$`) })[0];
      const states = {
        hint:
          screen.queryByText('stay_search_bar_arrival_blocked_hint') !== null,
        firstDay: (cell('13') as HTMLButtonElement).disabled,
        laterSaturday: (cell('20') as HTMLButtonElement).disabled,
      };
      view.unmount();
      return states;
    };
    expect(dayCells()).toEqual({
      hint: true,
      firstDay: true,
      laterSaturday: true,
    });
    expect(dayCells('2030-04-13')).toEqual({
      hint: true,
      firstDay: false,
      laterSaturday: true,
    });
    // A day ticket's arrival is not checked by the API.
    expect(dayCells(undefined, true)).toEqual({
      hint: false,
      firstDay: false,
      laterSaturday: false,
    });
  });

  it('leaves the dates empty when the page has no default for them', () => {
    render(
      <StaySearchBar
        bookingSettings={null}
        initialStart={null}
        initialEnd={null}
        onSearch={jest.fn()}
      />,
    );
    expect(
      screen.getByRole('button', { name: /stay_search_bar_dates_placeholder/ }),
    ).toBeInTheDocument();
  });

  describe('default arrival, two weeks out from Saturday 2030-03-30', () => {
    beforeEach(() => {
      jest.useFakeTimers().setSystemTime(new Date('2030-03-30T10:00:00'));
      mockUser = null;
    });
    afterEach(() => {
      jest.useRealTimers();
      mockUser = null;
    });

    const datesButton = () =>
      screen.getByRole('button', { name: /Apr \d+ – Apr \d+/ });

    it('moves a guest off the closed Saturday', () => {
      render(<StaySearchBar bookingSettings={null} onSearch={jest.fn()} />);
      expect(datesButton()).toHaveTextContent('Apr 14 – Apr 15');
    });

    it('opens the calendar on the selected arrival month', () => {
      render(
        <StaySearchBar
          bookingSettings={null}
          initialStart="2030-07-10"
          initialEnd="2030-07-12"
          onSearch={jest.fn()}
        />,
      );
      fireEvent.click(screen.getByRole('button', { name: /Jul 10 – Jul 12/ }));
      expect(screen.getByText('July 2030')).toBeInTheDocument();
    });

    it('gives an admin the unshifted default once the roles load, but keeps picked dates', () => {
      const view = render(
        <StaySearchBar bookingSettings={null} onSearch={jest.fn()} />,
      );
      mockUser = { roles: ['admin'] };
      view.rerender(
        <StaySearchBar bookingSettings={null} onSearch={jest.fn()} />,
      );
      expect(datesButton()).toHaveTextContent('Apr 13 – Apr 14');
      view.unmount();

      mockUser = null;
      const picked = render(
        <StaySearchBar bookingSettings={null} onSearch={jest.fn()} />,
      );
      fireEvent.click(datesButton());
      fireEvent.click(screen.getAllByRole('gridcell', { name: /^16$/ })[0]);
      fireEvent.click(screen.getAllByRole('gridcell', { name: /^18$/ })[0]);
      act(() => {
        mockUser = { roles: ['admin'] };
      });
      picked.rerender(
        <StaySearchBar bookingSettings={null} onSearch={jest.fn()} />,
      );
      expect(datesButton()).toHaveTextContent('Apr 16 – Apr 18');
    });

    it('keeps a picked range that equals the default when the roles load', () => {
      const view = render(
        <StaySearchBar bookingSettings={null} onSearch={jest.fn()} />,
      );
      fireEvent.click(datesButton());
      fireEvent.click(screen.getAllByRole('gridcell', { name: /^16$/ })[0]);
      fireEvent.click(screen.getAllByRole('gridcell', { name: /^14$/ })[0]);
      fireEvent.click(screen.getAllByRole('gridcell', { name: /^15$/ })[0]);
      expect(datesButton()).toHaveTextContent('Apr 14 – Apr 15');
      act(() => {
        mockUser = { roles: ['admin'] };
      });
      view.rerender(
        <StaySearchBar bookingSettings={null} onSearch={jest.fn()} />,
      );
      expect(datesButton()).toHaveTextContent('Apr 14 – Apr 15');
    });

    it('sets no default when the next open arrival is past the booking horizon', () => {
      render(
        <StaySearchBar
          bookingSettings={{ maxBookingHorizon: 14 } as any}
          onSearch={jest.fn()}
        />,
      );
      expect(
        screen.getByRole('button', {
          name: /stay_search_bar_dates_placeholder/,
        }),
      ).toBeInTheDocument();
    });

    it('refuses to search from a closed arrival passed in', () => {
      render(
        <StaySearchBar
          bookingSettings={null}
          initialStart="2030-04-13"
          initialEnd="2030-04-15"
          onSearch={jest.fn()}
        />,
      );
      expect(
        screen.getByText('stay_search_bar_arrival_closed_error'),
      ).toBeInTheDocument();
      expect(
        screen.getByRole('button', { name: 'stay_search_bar_search' }),
      ).toBeDisabled();
    });
  });
});
