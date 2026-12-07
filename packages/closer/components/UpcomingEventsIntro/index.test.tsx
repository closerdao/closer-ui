import React from 'react';

import { screen, waitFor } from '@testing-library/react';

import { renderWithNextIntl } from '../../test/utils';
import { loadEvents } from '../../utils/events';
import UpcomingEventsIntro from './index';

// EventsList's read stays cold: it shows nothing until its own read lands.
jest.mock('../../utils/events', () => ({
  loadEvents: jest.fn(),
  useEvents: () => undefined,
}));
jest.mock('../../contexts/platform', () => ({
  usePlatform: () => ({ platform: { event: {} } }),
}));

describe('UpcomingEventsIntro', () => {
  const get = loadEvents as jest.Mock;
  beforeEach(() => get.mockReset());

  it('hides when there are no upcoming events', async () => {
    get.mockResolvedValue([]);

    const { container } = renderWithNextIntl(<UpcomingEventsIntro />);

    await waitFor(() => expect(get).toHaveBeenCalled());
    expect(get.mock.calls[0][0]).toMatchObject({ limit: 1, sort_by: 'start' });
    expect(container).toBeEmptyDOMElement();
  });

  it('shows when there is an upcoming event', async () => {
    get.mockResolvedValue([{ _id: 'e1', slug: 'fest', name: 'Fest' }]);

    renderWithNextIntl(<UpcomingEventsIntro />);

    expect(await screen.findByText('See all events')).toBeInTheDocument();
  });
});
