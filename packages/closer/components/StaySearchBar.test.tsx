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

  it('closes arrival days for a guest stay, not for an event stay', () => {
    const openDates = (ignoreArrivalBlocks: boolean) => {
      const view = render(
        <StaySearchBar
          bookingSettings={null}
          initialStart="2030-04-10"
          initialEnd="2030-04-13"
          ignoreArrivalBlocks={ignoreArrivalBlocks}
          onSearch={jest.fn()}
        />,
      );
      fireEvent.click(screen.getByRole('button', { name: /3 nights/i }));
      const hinted = screen.queryByText('stay_search_bar_arrival_blocked_hint');
      view.unmount();
      return hinted;
    };
    expect(openDates(false)).not.toBeNull();
    expect(openDates(true)).toBeNull();
  });
});
