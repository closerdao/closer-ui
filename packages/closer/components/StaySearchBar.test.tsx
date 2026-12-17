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
    const dayCells = (forcedArrivalDay?: string) => {
      const view = render(
        <StaySearchBar
          bookingSettings={null}
          initialStart="2030-04-15"
          initialEnd="2030-04-17"
          eventStartDate="2030-04-13"
          eventEndDate="2030-04-21"
          canSelectDates
          forcedArrivalDay={forcedArrivalDay}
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
  });
});
