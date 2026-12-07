import React from 'react';

import { screen } from '@testing-library/react';

import { renderWithNextIntl } from '../../test/utils';
import { loadEvents } from '../../utils/events';
import CustomPastEvents from './CustomPastEvents';

// The provider memoises platform; the effect reloads on a new one.
const mockPlatform = { event: {} };

jest.mock('../../utils/events', () => ({ loadEvents: jest.fn() }));

jest.mock('../../contexts/platform', () => ({
  usePlatform: () => ({ platform: mockPlatform }),
}));

describe('CustomPastEvents', () => {
  const get = loadEvents as jest.Mock;
  beforeEach(() => get.mockReset());

  it('says there are no events when there are none', async () => {
    get.mockResolvedValue([]);

    renderWithNextIntl(<CustomPastEvents />);

    expect(await screen.findByText('No upcoming events.')).toBeInTheDocument();
    expect(screen.queryByRole('list')).not.toBeInTheDocument();
  });

  it('lists the past events', async () => {
    get.mockResolvedValue([{ _id: 'e1', slug: 'fest', name: 'Fest' }]);

    renderWithNextIntl(<CustomPastEvents />);

    expect(await screen.findByRole('link', { name: 'Fest' })).toHaveAttribute(
      'href',
      '/events/fest',
    );
    expect(get.mock.calls[0][1]).toMatchObject({
      limit: 20,
      sort_by: '-start',
    });
  });
});
