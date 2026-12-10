import { event } from 'nextjs-google-analytics';

import { trackEvent } from './Analytics';

jest.mock('nextjs-google-analytics', () => ({ event: jest.fn() }));

describe('trackEvent', () => {
  beforeEach(() => jest.mocked(event).mockClear());

  it('sends the action as the GA event name and the category as its option', () => {
    trackEvent('Footer', 'Lead');

    expect(event).toHaveBeenCalledTimes(1);
    expect(event).toHaveBeenCalledWith('Lead', { category: 'Footer' });
  });

  it('passes an absent category through for the library to omit', () => {
    trackEvent(undefined, 'LeadError');

    expect(event).toHaveBeenCalledWith('LeadError', { category: undefined });
  });
});
