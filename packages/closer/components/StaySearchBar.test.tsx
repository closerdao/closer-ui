import React from 'react';

import { fireEvent, render, screen } from '@testing-library/react';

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

jest.mock('../contexts/auth', () => ({
  useAuth: () => ({ user: null }),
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
});
