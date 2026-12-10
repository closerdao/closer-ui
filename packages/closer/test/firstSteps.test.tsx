import { act, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { useAuth } from '../contexts/auth';
import { usePlatform } from '../contexts/platform';
import FirstStepsPage from '../pages/first-steps';
import { trpcMock } from './trpcMock';
import { renderWithNextIntl } from './utils';

jest.mock('../utils/trpc', () => require('./trpcMock').mockTrpcModule());
beforeEach(() => {
  trpcMock.page.create.mutate.mockResolvedValue({});
});

const createPage = trpcMock.page.create.mutate;
const userList = trpcMock.user.list.query;

jest.mock('../utils/hubEndpoints', () => ({
  triggerDeploy: jest.fn(() => Promise.resolve()),
}));
const { triggerDeploy } = jest.requireMock('../utils/hubEndpoints');

jest.mock('../contexts/auth', () => ({ useAuth: jest.fn() }));
jest.mock('../contexts/platform', () => ({ usePlatform: jest.fn() }));
// The page imports the named export; the hook module offers both, so mock both
// with one function. `jest.mock` is hoisted above the file's consts, so the
// shared instance has to be created inside the factory and read back after.
jest.mock('../hooks/useRBAC', () => {
  const hook = jest.fn();
  return { __esModule: true, default: hook, useRBAC: hook };
});

const mockUseRBAC = jest.requireMock('../hooks/useRBAC').useRBAC as jest.Mock;

const mockRouter = {
  query: {} as Record<string, any>,
  push: jest.fn(),
  replace: jest.fn(),
  pathname: '/first-steps',
  asPath: '/first-steps',
  locales: ['en'],
};
jest.mock('next/router', () => ({ useRouter: () => mockRouter }));

/** Config rows as the platform store hands them back. */
const configRows = (bySlug: Record<string, any>) =>
  Object.entries(bySlug).map(([slug, value]) => ({ slug, value }));

const makePlatform = (rows: any[] = []) => ({
  config: {
    get: jest.fn().mockResolvedValue({ results: { toJS: () => rows } }),
    getOne: jest.fn().mockResolvedValue({}),
    find: jest.fn(() => ({ toJS: () => rows })),
    patch: jest.fn().mockResolvedValue({}),
    post: jest.fn().mockResolvedValue({}),
    put: jest.fn().mockResolvedValue({ type: 'PUT_SUCCESS' }),
  },
  user: { patch: jest.fn().mockResolvedValue({}) },
});

const setup = ({
  config = {},
  step,
  hasAccess = true,
  roles = ['admin'],
}: {
  config?: Record<string, any>;
  step?: string;
  hasAccess?: boolean;
  roles?: string[];
} = {}) => {
  const platform = makePlatform(configRows(config));
  mockRouter.query = step ? { step } : {};
  (useAuth as jest.Mock).mockReturnValue({
    user: { _id: 'user-1', roles, settings: {} },
    refetchUser: jest.fn(),
  });
  (usePlatform as jest.Mock).mockReturnValue({ platform });
  mockUseRBAC.mockReturnValue({ hasAccess: () => hasAccess });
  return platform;
};

beforeEach(() => {
  jest.clearAllMocks();
  // Skips are mirrored to localStorage, so one test's skip would otherwise
  // arrive already-set in the next.
  window.localStorage.clear();
  userList.mockResolvedValue([]);
  delete process.env.NEXT_PUBLIC_FEATURE_BOOKING;
});

describe('FirstStepsPage access', () => {
  it('hides itself from anyone without FirstSteps access', async () => {
    setup({ hasAccess: false });
    // The status hook still loads in the background even though the page
    // renders nothing for this viewer; flush it inside act so its updates
    // do not land after the test tears down.
    await act(async () => {
      renderWithNextIntl(<FirstStepsPage />);
    });
    expect(screen.queryByText('Name your village')).toBeNull();
  });
});

describe('a non-admin granted FirstSteps', () => {
  const notice = 'Only admins can change these settings.';

  it('sees config steps read-only and can still move on', async () => {
    setup({ roles: ['space-host'] });
    renderWithNextIntl(<FirstStepsPage />);
    await screen.findByText('Name your village');

    expect(screen.getByText(notice)).toBeTruthy();
    expect(screen.getByLabelText('Platform name')).toBeDisabled();
    expect(screen.queryByTestId('first-steps-save')).toBeNull();

    await userEvent.click(screen.getByText('Next'));
    expect(mockRouter.push).toHaveBeenCalled();
  });

  it('cannot toggle features', async () => {
    setup({ roles: ['space-host'], step: 'features' });
    renderWithNextIntl(<FirstStepsPage />);
    await screen.findByText('Pick your features');

    expect(screen.getByTestId('first-steps-feature-events')).toBeDisabled();
  });

  it('can still create pages, which are not platform config', async () => {
    setup({ roles: ['space-host'], step: 'pages' });
    renderWithNextIntl(<FirstStepsPage />);
    await screen.findByText('Create your pages');

    expect(screen.queryByText(notice)).toBeNull();
    expect(screen.getByTestId('first-steps-create-page-home')).toBeEnabled();
  });

  it('leaves admins with the editable step', async () => {
    setup();
    renderWithNextIntl(<FirstStepsPage />);
    await screen.findByText('Name your village');

    expect(screen.queryByText(notice)).toBeNull();
    expect(screen.getByLabelText('Platform name')).toBeEnabled();
    expect(screen.getByTestId('first-steps-save')).toBeTruthy();
  });
});

describe('the identity step', () => {
  it('opens first on a fresh instance', async () => {
    setup();
    renderWithNextIntl(<FirstStepsPage />);
    expect(await screen.findByText('Name your village')).toBeTruthy();
  });

  it('saves the general config with what was typed', async () => {
    const platform = setup();
    renderWithNextIntl(<FirstStepsPage />);
    await screen.findByText('Name your village');

    const field = screen.getByLabelText('Platform name');
    await userEvent.type(field, 'Moos');
    await userEvent.click(screen.getByTestId('first-steps-save'));

    await waitFor(() => {
      expect(platform.config.post).toHaveBeenCalled();
    });
    const [payload] = (platform.config.post as jest.Mock).mock.calls[0];
    expect(payload.slug).toBe('general');
    expect(payload.value.platformName).toBe('Moos');
  });

  it('shows what was saved, not the store cache', async () => {
    const platform = setup();
    // The store answers the first read from the API and would answer the next
    // from its cache, which the save never updates. Force must bypass it.
    (platform.config.get as jest.Mock)
      .mockResolvedValueOnce({ results: { toJS: () => [] } })
      .mockResolvedValue({
        results: {
          toJS: () => configRows({ general: { platformName: 'Moos' } }),
        },
      });
    renderWithNextIntl(<FirstStepsPage />);
    await screen.findByText('Name your village');

    await userEvent.type(screen.getByLabelText('Platform name'), 'Moos');
    await userEvent.click(screen.getByTestId('first-steps-save'));

    await waitFor(() => {
      expect(platform.config.get).toHaveBeenLastCalledWith(undefined, {
        force: true,
      });
    });
    expect(screen.getByLabelText('Platform name')).toHaveValue('Moos');
    // Saved, so nothing is left to save.
    expect(screen.getByText('Saved')).toBeTruthy();
  });

  it('patches rather than creates when the config already exists', async () => {
    const platform = setup({ config: { general: { platformName: 'Moos' } } });
    renderWithNextIntl(<FirstStepsPage />);
    await screen.findByText('Name your village');

    await userEvent.type(screen.getByLabelText('Team email'), 'a@b.co');
    await userEvent.click(screen.getByTestId('first-steps-save'));

    await waitFor(() => {
      expect(platform.config.patch).toHaveBeenCalled();
    });
    expect(platform.config.post).not.toHaveBeenCalled();
  });
});

describe('the features step', () => {
  it('offers a live toggle for a feature its environment allows', async () => {
    const platform = setup({ step: 'features' });
    renderWithNextIntl(<FirstStepsPage />);
    await screen.findByText('Pick your features');

    await userEvent.click(screen.getByTestId('first-steps-feature-events'));

    await waitFor(() => {
      expect(platform.config.post).toHaveBeenCalled();
    });
    const [payload] = (platform.config.post as jest.Mock).mock.calls[0];
    expect(payload.slug).toBe('events');
    expect(payload.value.enabled).toBe(true);
  });

  it('shows the environment variable instead of a toggle when locked', async () => {
    setup({ step: 'features' });
    renderWithNextIntl(<FirstStepsPage />);
    await screen.findByText('Pick your features');

    // Booking has no env flag set in this run, so it must not be switchable.
    expect(screen.queryByTestId('first-steps-feature-booking')).toBeNull();
    expect(screen.getByText('NEXT_PUBLIC_FEATURE_BOOKING=true')).toBeTruthy();
  });
});

describe('the pages step', () => {
  it('seeds a page with the identity that was just saved, not the snapshot', async () => {
    setup({
      step: 'pages',
      config: {
        general: {
          platformName: 'Moos',
          teamEmail: 'hi@moos.co',
          country: 'PT',
        },
      },
    });
    renderWithNextIntl(<FirstStepsPage />);
    await screen.findByText('Create your pages');

    await userEvent.click(screen.getByTestId('first-steps-create-page-home'));

    await waitFor(() => {
      expect(createPage).toHaveBeenCalled();
    });
    const [payload] = createPage.mock.calls[0];
    expect(payload.slug).toBe('/');
    // The virtual id and the unsaved marker must not reach the record.
    expect(payload._id).toBeUndefined();
    expect(payload.isDefault).toBeUndefined();
    // The live platform name reaches the seeded copy.
    expect(JSON.stringify(payload)).toContain('Moos');
  });
});

describe('the team step', () => {
  const staff = (
    users: { _id: string; screenname: string; roles: string[] }[],
  ) => userList.mockResolvedValue(users);

  it('lists who holds each role, marking the viewer', async () => {
    setup({ step: 'team' });
    staff([
      { _id: 'user-1', screenname: 'Sam', roles: ['admin'] },
      { _id: 'user-2', screenname: 'Ana', roles: ['space-host', 'team'] },
    ]);
    renderWithNextIntl(<FirstStepsPage />);
    await screen.findByText('Invite your team');

    const admin = await screen.findByTestId('first-steps-role-admin');
    expect(admin.textContent).toContain('Sam');
    expect(admin.textContent).toContain('you');
    expect(
      screen.getByTestId('first-steps-role-space-host').textContent,
    ).toContain('Ana');
    expect(screen.getByTestId('first-steps-role-team').textContent).toContain(
      'Ana',
    );
    expect(
      screen.getByTestId('first-steps-role-accounting').textContent,
    ).toContain('Nobody yet');

    expect(userList.mock.calls[0][0].roles).toContain('space-host');
  });

  it('is done once two people besides the viewer hold a role', async () => {
    setup({ step: 'team' });
    staff([
      { _id: 'user-1', screenname: 'Sam', roles: ['admin'] },
      { _id: 'user-2', screenname: 'Ana', roles: ['space-host'] },
      { _id: 'user-3', screenname: 'Bo', roles: ['team'] },
    ]);
    renderWithNextIntl(<FirstStepsPage />);
    await screen.findByText('Invite your team');

    expect(await screen.findByTestId('first-steps-done-badge')).toBeTruthy();
  });

  it('is not done with only one other person', async () => {
    setup({ step: 'team' });
    staff([
      { _id: 'user-1', screenname: 'Sam', roles: ['admin'] },
      { _id: 'user-2', screenname: 'Ana', roles: ['space-host'] },
    ]);
    renderWithNextIntl(<FirstStepsPage />);
    await screen.findByText('Invite your team');

    expect(screen.queryByTestId('first-steps-done-badge')).toBeNull();
  });
});

describe('the launch step', () => {
  it('triggers a deploy', async () => {
    setup({ step: 'launch' });
    renderWithNextIntl(<FirstStepsPage />);
    await screen.findByText('Go live');

    await userEvent.click(screen.getByTestId('first-steps-deploy'));

    await waitFor(() => {
      expect(triggerDeploy).toHaveBeenCalled();
    });
    expect(
      await screen.findByTestId('first-steps-deploy-started'),
    ).toBeTruthy();
  });

  it.each([['team'], ['admin']])('offers Deploy to %s', async (role) => {
    setup({ step: 'launch', roles: [role] });
    renderWithNextIntl(<FirstStepsPage />);
    await screen.findByText('Go live');

    expect(screen.getByTestId('first-steps-deploy')).toBeTruthy();
    expect(screen.queryByTestId('first-steps-deploy-team-only')).toBeNull();
  });

  it('offers no Deploy to a viewer without team or admin', async () => {
    setup({ step: 'launch', roles: ['space-host'] });
    renderWithNextIntl(<FirstStepsPage />);
    await screen.findByText('Go live');

    expect(screen.queryByTestId('first-steps-deploy')).toBeNull();
    expect(
      screen.getByText('A team member or admin can deploy the site.'),
    ).toBeTruthy();
  });

  it('lists what is still outstanding', async () => {
    setup({ step: 'launch' });
    renderWithNextIntl(<FirstStepsPage />);
    await screen.findByText('Go live');
    expect(screen.getByText('Still outstanding')).toBeTruthy();
  });
});

describe('the money step', () => {
  it('shows Stripe connect after a failed return, with card payments still on', async () => {
    setup({ step: 'money' });
    mockRouter.query = { step: 'money', stripeConnect: 'failed' };
    renderWithNextIntl(<FirstStepsPage />);

    expect(
      await screen.findByText(
        'Stripe Connect did not finish. The account was not saved.',
      ),
    ).toBeTruthy();
    expect(
      screen.getByRole('button', { name: 'Connect Stripe account' }),
    ).toBeTruthy();

    await waitFor(() => {
      const [cardPaymentOn] = screen.getAllByRole('radio', { name: 'True' });
      expect(cardPaymentOn).toBeChecked();
    });
  });
});

describe('the money step payment connection', () => {
  it('shows a note instead of the payment connection, without reading its status', async () => {
    setup({
      step: 'money',
      roles: ['space-host'],
      config: { payment: { cardPayment: true } },
    });
    renderWithNextIntl(<FirstStepsPage />);
    await screen.findByText('Take payments');

    expect(
      await screen.findByText(
        'Only admins can view and manage the payment connection.',
      ),
    ).toBeTruthy();
    expect(
      screen.queryByRole('button', { name: 'Connect Stripe account' }),
    ).toBeNull();
    expect(trpcMock.stripeConnect.status.query).not.toHaveBeenCalled();
  });

  it('leaves admins with the payment connection and its status', async () => {
    setup({ step: 'money', config: { payment: { cardPayment: true } } });
    renderWithNextIntl(<FirstStepsPage />);

    expect(
      await screen.findByRole('button', { name: 'Connect Stripe account' }),
    ).toBeTruthy();
    expect(screen.queryByTestId('first-steps-stripe-admin-only')).toBeNull();
    await waitFor(() => {
      expect(trpcMock.stripeConnect.status.query).toHaveBeenCalled();
    });
  });
});

describe('skipping', () => {
  it('records an optional step as skipped on the user', async () => {
    const platform = setup({ step: 'money' });
    renderWithNextIntl(<FirstStepsPage />);
    await screen.findByText('Take payments');

    await userEvent.click(screen.getByText('Skip this step'));

    await waitFor(() => {
      expect(platform.user.patch).toHaveBeenCalled();
    });
    const [, payload] = (platform.user.patch as jest.Mock).mock.calls[0];
    expect(payload.settings.first_steps.skipped).toContain('money');
  });

  it('offers no skip on a required step', async () => {
    setup();
    renderWithNextIntl(<FirstStepsPage />);
    await screen.findByText('Name your village');
    expect(screen.queryByText('Skip this step')).toBeNull();
  });
});

describe('the full-screen shell', () => {
  it('owns the viewport instead of mounting the dashboard layout', async () => {
    setup();
    const { container } = renderWithNextIntl(<FirstStepsPage />);
    await screen.findByText('Name your village');

    // The dashboard sidebar would bring a second navigation onto the screen.
    expect(container.querySelector('aside')).toBeNull();
    expect(container.querySelector('.min-h-screen')).toBeTruthy();
  });

  it('offers one way out, back to the dashboard', async () => {
    setup();
    renderWithNextIntl(<FirstStepsPage />);
    await screen.findByText('Name your village');

    expect(screen.getByTestId('first-steps-exit')).toHaveAttribute(
      'href',
      '/dashboard',
    );
  });

  it('shows where the admin is in the flow', async () => {
    setup({ step: 'team' });
    renderWithNextIntl(<FirstStepsPage />);
    await screen.findByText('Invite your team');

    // `stays` is hidden without booking, so team is 6 of 7.
    expect(screen.getByText('Step 6 of 7')).toBeTruthy();
  });

  it('marks a skipped step in the header', async () => {
    setup({ step: 'money' });
    renderWithNextIntl(<FirstStepsPage />);
    await screen.findByText('Take payments');

    await userEvent.click(screen.getByText('Skip this step'));

    expect(await screen.findByTestId('first-steps-skipped-badge')).toBeTruthy();
  });
});
