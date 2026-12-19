import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { fromJS } from 'immutable';

import { renderWithNextIntl } from '../../test/utils';
import ConfigPage from './config';

const patch = jest.fn().mockResolvedValue({});

let storedConfigs: { slug: string; value: Record<string, unknown> }[] = [];
// Same reference per call, like the real store, or the page's `[myConfigs]` effect loops.
let storedConfigsImmutable: any = null;

jest.mock('../../contexts/auth', () => ({
  useAuth: () => ({ user: { _id: 'u1', roles: ['admin'] } }),
}));

jest.mock('../../hooks/useRBAC', () => {
  const stub = () => ({
    hasAccess: () => true,
    config: {},
    rbacLiveRevision: 1,
  });
  return { __esModule: true, default: stub, useRBAC: stub };
});

jest.mock('../../contexts/platform', () => ({
  usePlatform: () => ({
    platform: {
      config: {
        get: jest.fn().mockResolvedValue({}),
        getOne: jest.fn().mockResolvedValue({}),
        patch,
        post: jest.fn().mockResolvedValue({}),
        find: () => storedConfigsImmutable,
        findOne: (slug: string) => {
          const found = storedConfigs.find((c) => c.slug === slug);
          return found ? fromJS(found) : undefined;
        },
      },
    },
  }),
}));

describe('admin config — weekdays closed for arrival', () => {
  beforeEach(() => {
    storedConfigs = [
      { slug: 'general', value: { enabled: true, appName: 'tdf' } },
      {
        slug: 'booking-rules',
        value: { enabled: true, arrivalBlockedWeekdays: [' Saturday'] },
      },
    ];
    storedConfigsImmutable = fromJS(storedConfigs);
  });

  it('shows a capitalised stored weekday as closed and keeps it when another is added', async () => {
    renderWithNextIntl(<ConfigPage />);

    await userEvent.click(screen.getByText('Booking-rules'));

    expect(screen.getByRole('checkbox', { name: 'Saturday' })).toBeChecked();
    await userEvent.click(screen.getByRole('checkbox', { name: 'Monday' }));
    await userEvent.click(screen.getAllByRole('button', { name: /^save/i })[0]);

    await waitFor(() => expect(patch).toHaveBeenCalled());
    expect(patch.mock.calls[0][1].value.arrivalBlockedWeekdays).toEqual([
      'monday',
      'saturday',
    ]);
  });
});
