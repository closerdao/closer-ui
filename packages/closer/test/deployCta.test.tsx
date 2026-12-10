import React from 'react';

import DeployCTA from '../components/VillageUI/DeployCTA';

import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { Village } from '../types/village';
import {
  DeployVillageError,
  deployVillage,
  isVillageSubdomainTaken,
  reactivateVillage,
  resetVillageDeploy,
  retireVillage,
  suspendVillage,
  updateVillage,
} from '../utils/village.utils';
import { renderWithNextIntl } from './utils';

jest.mock('../utils/village.utils', () => ({
  ...jest.requireActual('../utils/village.utils'),
  deployVillage: jest.fn(),
  isVillageSubdomainTaken: jest.fn(),
  reactivateVillage: jest.fn(),
  resetVillageDeploy: jest.fn(),
  retireVillage: jest.fn(),
  suspendVillage: jest.fn(),
  updateVillage: jest.fn(),
}));

beforeEach(() => {
  [
    deployVillage,
    isVillageSubdomainTaken,
    reactivateVillage,
    resetVillageDeploy,
    retireVillage,
    suspendVillage,
    updateVillage,
  ].forEach((fn) => jest.mocked(fn).mockReset());
});

const village = (overrides: Partial<Village> = {}): Village =>
  ({
    _id: 'v1',
    slug: 'riverbank',
    name: 'Riverbank',
    description: '',
    tags: [],
    country: 'Portugal',
    coords: [-8.6, 41.1],
    status: 'planning',
    contact: { email: 'hello@riverbank.pt' },
    onboardingStatus: 'subscribed',
    ...overrides,
  }) as Village;

const card = () => screen.getByTestId('deploy-cta');

describe('DeployCTA states', () => {
  it('offers the button when the village is ready and the viewer may press it', () => {
    renderWithNextIntl(<DeployCTA village={village()} canDeploy />);

    expect(card()).toHaveAttribute('data-deploy-state', 'ready');
    expect(
      screen.getByRole('button', { name: /deploy village/i }),
    ).toBeEnabled();
  });

  it('is read-only for a viewer who may not deploy', () => {
    renderWithNextIntl(<DeployCTA village={village()} />);

    expect(card()).toHaveAttribute('data-deploy-state', 'ready');
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('names why the viewer sees the card, and stays quiet for a public visitor', () => {
    const { unmount } = renderWithNextIntl(
      <DeployCTA village={village()} accessReason="creator" />,
    );

    expect(screen.getByTestId('village-access-reason')).toHaveTextContent(
      /village creator/i,
    );
    unmount();

    renderWithNextIntl(<DeployCTA village={village()} />);
    expect(
      screen.queryByTestId('village-access-reason'),
    ).not.toBeInTheDocument();
  });

  // A missing slug no longer sends anyone to the edit page: the card offers
  // the address field itself, prefilled from the village name.
  it('offers the address field when the slug is missing', () => {
    renderWithNextIntl(<DeployCTA village={village({ slug: '' })} canDeploy />);

    expect(card()).toHaveAttribute('data-deploy-state', 'not_ready');
    expect(screen.getByLabelText(/your address/i)).toHaveValue('riverbank');
    expect(
      screen.getByRole('button', { name: /deploy village/i }),
    ).toBeEnabled();
  });

  it('still blocks a missing slug for a viewer who cannot set one here', () => {
    renderWithNextIntl(<DeployCTA village={village({ slug: '' })} />);

    expect(card()).toHaveAttribute('data-deploy-state', 'not_ready');
    expect(screen.getByText(/no slug/i)).toBeInTheDocument();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  // The route falls back to the creator's account email, which this page
  // cannot see — so a missing address must not disable the button.
  it('warns about a missing founder email without blocking', () => {
    renderWithNextIntl(
      <DeployCTA village={village({ contact: undefined })} canDeploy />,
    );

    expect(card()).toHaveAttribute('data-deploy-state', 'ready');
    expect(screen.getByText(/no founder email/i)).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: /deploy village/i }),
    ).toBeEnabled();
  });

  it.each(['deploy_requested', 'deploying'])(
    'disables the button while %s',
    (onboardingStatus) => {
      renderWithNextIntl(
        <DeployCTA
          village={village({ onboardingStatus } as Partial<Village>)}
          canDeploy
        />,
      );

      expect(card()).toHaveAttribute('data-deploy-state', 'in_progress');
      expect(screen.getByRole('button')).toBeDisabled();
    },
  );

  it('shows the deploy error and a retry after a failure', () => {
    renderWithNextIntl(
      <DeployCTA
        village={village({
          onboardingStatus: 'failed',
          deployError: 'DNS record already exists',
        })}
        canDeploy
      />,
    );

    expect(card()).toHaveAttribute('data-deploy-state', 'failed');
    expect(screen.getByText('DNS record already exists')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /retry deploy/i })).toBeEnabled();
  });

  it('offers no retry to a viewer who may not deploy', () => {
    renderWithNextIntl(
      <DeployCTA
        village={village({
          onboardingStatus: 'failed',
          deployError: 'DNS record already exists',
        })}
      />,
    );

    expect(screen.getByText('DNS record already exists')).toBeInTheDocument();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('links the app and API once live', () => {
    renderWithNextIntl(
      <DeployCTA
        village={village({
          onboardingStatus: 'live',
          managed: true,
          appUrl: 'https://riverbank.closer.earth',
          apiUrl: 'https://api.riverbank.closer.earth',
        })}
        canDeploy
      />,
    );

    expect(card()).toHaveAttribute('data-deploy-state', 'live');
    expect(screen.getByRole('link', { name: /open app/i })).toHaveAttribute(
      'href',
      'https://riverbank.closer.earth',
    );
    expect(screen.getByRole('link', { name: /open api/i })).toHaveAttribute(
      'href',
      'https://api.riverbank.closer.earth',
    );
  });

  // A hand-marked live village (TDF-style) predates procurement.
  it('marks an unmanaged live village as such', () => {
    renderWithNextIntl(
      <DeployCTA village={village({ onboardingStatus: 'live' })} canDeploy />,
    );

    expect(card()).toHaveAttribute('data-deploy-state', 'unmanaged_live');
    expect(screen.getByText(/marked live by hand/i)).toBeInTheDocument();
  });

  it('renders suspended without any action', () => {
    renderWithNextIntl(
      <DeployCTA
        village={village({ onboardingStatus: 'suspended' })}
        canDeploy
      />,
    );

    expect(card()).toHaveAttribute('data-deploy-state', 'suspended');
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('offers an admin a redeploy button on a live village marked by hand', async () => {
    const deploy = jest
      .mocked(deployVillage)
      .mockResolvedValue({ village: village({ onboardingStatus: 'live' }) });
    renderWithNextIntl(
      <DeployCTA
        village={village({ onboardingStatus: 'live' })}
        canDeploy
        isAdmin
      />,
    );

    await userEvent.click(screen.getByRole('button', { name: /redeploy/i }));
    await waitFor(() => expect(deploy).toHaveBeenCalledWith('v1'));
  });

  it('offers an admin a redeploy button on a suspended village marked by hand', () => {
    renderWithNextIntl(
      <DeployCTA
        village={village({ onboardingStatus: 'suspended' })}
        canDeploy
        isAdmin
      />,
    );

    expect(screen.getByRole('button', { name: /redeploy/i })).toBeEnabled();
  });

  it.each(['live', 'suspended'] as const)(
    'offers no redeploy on a managed %s village, even to an admin',
    (onboardingStatus) => {
      renderWithNextIntl(
        <DeployCTA
          village={village({ onboardingStatus, managed: true })}
          canDeploy
          isAdmin
        />,
      );

      expect(
        screen.queryByRole('button', { name: /redeploy/i }),
      ).not.toBeInTheDocument();
      expect(screen.queryByText(/will deploy as/i)).not.toBeInTheDocument();
    },
  );

  it('keeps live and suspended read-only for non-admins', () => {
    renderWithNextIntl(
      <DeployCTA village={village({ onboardingStatus: 'live' })} canDeploy />,
    );

    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });
});

describe('DeployCTA missing founder email', () => {
  it('warns a read-only viewer on a failed village', () => {
    renderWithNextIntl(
      <DeployCTA
        village={village({ onboardingStatus: 'failed', contact: undefined })}
      />,
    );

    expect(card()).toHaveAttribute('data-deploy-state', 'failed');
    expect(card()).toHaveTextContent(/founder email/i);
  });

  it('warns a read-only viewer on a village that is not ready', () => {
    renderWithNextIntl(
      <DeployCTA village={village({ slug: '', contact: undefined })} />,
    );

    expect(card()).toHaveAttribute('data-deploy-state', 'not_ready');
    expect(card()).toHaveTextContent(/founder email/i);
  });
});

describe('DeployCTA review form', () => {
  const deployed = () => village({ onboardingStatus: 'deploy_requested' });

  it('deploys without a PATCH when nothing was edited', async () => {
    const deploy = jest
      .mocked(deployVillage)
      .mockResolvedValue({ village: deployed() });
    const save = jest.mocked(updateVillage);

    renderWithNextIntl(<DeployCTA village={village()} canDeploy />);
    await userEvent.click(
      screen.getByRole('button', { name: /deploy village/i }),
    );

    await waitFor(() => expect(deploy).toHaveBeenCalledWith('v1'));
    expect(save).not.toHaveBeenCalled();
  });

  it('saves an edited address before deploying', async () => {
    const deploy = jest
      .mocked(deployVillage)
      .mockResolvedValue({ village: deployed() });
    const save = jest
      .mocked(updateVillage)
      .mockResolvedValue(village({ slug: 'river-bend' }));
    const isSubdomainTaken = jest
      .mocked(isVillageSubdomainTaken)
      .mockResolvedValue(false);

    renderWithNextIntl(<DeployCTA village={village()} canDeploy />);
    const address = screen.getByLabelText(/your address/i);
    await userEvent.clear(address);
    await userEvent.type(address, 'River Bend!');
    await userEvent.click(
      screen.getByRole('button', { name: /deploy village/i }),
    );

    await waitFor(() =>
      expect(save).toHaveBeenCalledWith('v1', { slug: 'river-bend' }),
    );
    expect(isSubdomainTaken).toHaveBeenCalledWith('river-bend', 'v1');
    expect(deploy).toHaveBeenCalledWith('v1');
  });

  it('refuses a taken address without deploying', async () => {
    const deploy = jest.mocked(deployVillage);
    const save = jest.mocked(updateVillage);
    jest.mocked(isVillageSubdomainTaken).mockResolvedValue(true);

    renderWithNextIntl(<DeployCTA village={village()} canDeploy />);
    const address = screen.getByLabelText(/your address/i);
    await userEvent.clear(address);
    await userEvent.type(address, 'taken-name');
    await userEvent.click(
      screen.getByRole('button', { name: /deploy village/i }),
    );

    expect(await screen.findByRole('alert')).toHaveTextContent(
      /already taken/i,
    );
    expect(save).not.toHaveBeenCalled();
    expect(deploy).not.toHaveBeenCalled();
  });

  // No projectManager on the village, so the contact is the field the route
  // resolves — the edit lands there.
  it('saves an edited owner email to the contact before deploying', async () => {
    const deploy = jest
      .mocked(deployVillage)
      .mockResolvedValue({ village: deployed() });
    const save = jest.mocked(updateVillage).mockResolvedValue(village());

    renderWithNextIntl(<DeployCTA village={village()} canDeploy />);
    const email = screen.getByLabelText(/owner email/i);
    await userEvent.clear(email);
    await userEvent.type(email, 'founder@riverbank.pt');
    await userEvent.click(
      screen.getByRole('button', { name: /deploy village/i }),
    );

    await waitFor(() =>
      expect(save).toHaveBeenCalledWith('v1', {
        contact: { email: 'founder@riverbank.pt' },
      }),
    );
    expect(deploy).toHaveBeenCalledWith('v1');
  });

  // The route reads projectManager.email before contact.email, so when the
  // village has one, the edit must land there for the review to win.
  it('writes the email to the project manager when that field is set', async () => {
    const _deploy = jest
      .mocked(deployVillage)
      .mockResolvedValue({ village: deployed() });
    const save = jest.mocked(updateVillage).mockResolvedValue(village());

    renderWithNextIntl(
      <DeployCTA
        village={village({
          projectManager: { name: 'Ana', email: 'ana@riverbank.pt' },
        })}
        canDeploy
      />,
    );
    const email = screen.getByLabelText(/owner email/i);
    expect(email).toHaveValue('ana@riverbank.pt');
    await userEvent.clear(email);
    await userEvent.type(email, 'founder@riverbank.pt');
    await userEvent.click(
      screen.getByRole('button', { name: /deploy village/i }),
    );

    await waitFor(() =>
      expect(save).toHaveBeenCalledWith('v1', {
        projectManager: { name: 'Ana', email: 'founder@riverbank.pt' },
      }),
    );
  });

  it('rejects a malformed email without touching the API', async () => {
    const deploy = jest.mocked(deployVillage);
    const save = jest.mocked(updateVillage);

    renderWithNextIntl(<DeployCTA village={village()} canDeploy />);
    const email = screen.getByLabelText(/owner email/i);
    await userEvent.clear(email);
    await userEvent.type(email, 'not-an-email');
    await userEvent.click(
      screen.getByRole('button', { name: /deploy village/i }),
    );

    expect(await screen.findByRole('alert')).toHaveTextContent(
      /look like an email/i,
    );
    expect(save).not.toHaveBeenCalled();
    expect(deploy).not.toHaveBeenCalled();
  });

  it('keeps the address read-only on a retry — the slug is frozen', () => {
    renderWithNextIntl(
      <DeployCTA village={village({ onboardingStatus: 'failed' })} canDeploy />,
    );

    expect(screen.queryByLabelText(/your address/i)).not.toBeInTheDocument();
    expect(screen.getByText(/will deploy as riverbank/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/owner email/i)).toHaveValue(
      'hello@riverbank.pt',
    );
  });
});

describe('DeployCTA deploy call', () => {
  it('hands the returned village back on a clean 202', async () => {
    const deployed = village({ onboardingStatus: 'deploy_requested' });
    const deploy = jest
      .mocked(deployVillage)
      .mockResolvedValue({ village: deployed });
    const onDeployed = jest.fn();

    renderWithNextIntl(
      <DeployCTA village={village()} canDeploy onDeployed={onDeployed} />,
    );
    await userEvent.click(
      screen.getByRole('button', { name: /deploy village/i }),
    );

    await waitFor(() => expect(onDeployed).toHaveBeenCalledWith(deployed));
    expect(deploy).toHaveBeenCalledWith('v1');
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  // 202 + warning: recorded, but procurement never answered. Not a failure,
  // and not a clean hand-off either.
  it('says so when the request was recorded but procurement was unreachable', async () => {
    const _deploy = jest.mocked(deployVillage).mockResolvedValue({
      village: village({ onboardingStatus: 'deploy_requested' }),
      warning: 'procurement_unreachable',
    });

    renderWithNextIntl(<DeployCTA village={village()} canDeploy />);
    await userEvent.click(
      screen.getByRole('button', { name: /deploy village/i }),
    );

    const status = await screen.findByRole('status');
    expect(status).toHaveTextContent(/did not answer/i);
    expect(status).toHaveTextContent('procurement_unreachable');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('surfaces the error text procurement sent on a 4xx', async () => {
    const _deploy = jest
      .mocked(deployVillage)
      .mockRejectedValue(
        new DeployVillageError(
          'Subdomain riverbank is taken',
          409,
          'slug_taken',
        ),
      );

    renderWithNextIntl(<DeployCTA village={village()} canDeploy />);
    await userEvent.click(
      screen.getByRole('button', { name: /deploy village/i }),
    );

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Subdomain riverbank is taken');
    expect(alert).toHaveTextContent('slug_taken');
  });

  // A bare 409 is the route's own double-press guard, not procurement's.
  it('explains a bare 409 in its own words', async () => {
    const _deploy = jest
      .mocked(deployVillage)
      .mockRejectedValue(new DeployVillageError('Conflict', 409));

    renderWithNextIntl(<DeployCTA village={village()} canDeploy />);
    await userEvent.click(
      screen.getByRole('button', { name: /deploy village/i }),
    );

    expect(await screen.findByRole('alert')).toHaveTextContent(
      /already in progress/i,
    );
  });

  it('surfaces a 403 for a viewer the API refuses', async () => {
    const _deploy = jest
      .mocked(deployVillage)
      .mockRejectedValue(
        new DeployVillageError('You may not deploy this village', 403),
      );

    renderWithNextIntl(<DeployCTA village={village()} canDeploy />);
    await userEvent.click(
      screen.getByRole('button', { name: /deploy village/i }),
    );

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'You may not deploy this village',
    );
  });
});

describe('DeployCTA retired state', () => {
  it('explains retention and offers an admin Redeploy', () => {
    renderWithNextIntl(
      <DeployCTA
        village={village({ onboardingStatus: 'retired', managed: true })}
        isAdmin
      />,
    );

    expect(card()).toHaveAttribute('data-deploy-state', 'retired');
    expect(screen.getByText(/kept for 90 days/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /redeploy/i })).toBeEnabled();
  });

  it('is read-only for a non-admin', () => {
    renderWithNextIntl(
      <DeployCTA
        village={village({ onboardingStatus: 'retired', managed: true })}
        canDeploy
      />,
    );

    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });
});

describe('DeployCTA lifecycle controls — visibility', () => {
  it('offers Suspend and Retire on a managed live village to admin/team', () => {
    renderWithNextIntl(
      <DeployCTA
        village={village({ onboardingStatus: 'live', managed: true })}
        canManageLifecycle
      />,
    );

    expect(
      screen.getByRole('button', { name: /^suspend$/i }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: /^retire$/i }),
    ).toBeInTheDocument();
  });

  it('offers Reactivate and Retire on a suspended village to admin/team', () => {
    renderWithNextIntl(
      <DeployCTA
        village={village({ onboardingStatus: 'suspended' })}
        canManageLifecycle
      />,
    );

    expect(
      screen.getByRole('button', { name: /^reactivate$/i }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: /^retire$/i }),
    ).toBeInTheDocument();
  });

  it('hides lifecycle controls from a founder/ambassador who may only deploy', () => {
    renderWithNextIntl(
      <DeployCTA
        village={village({ onboardingStatus: 'live', managed: true })}
        canDeploy
      />,
    );

    expect(
      screen.queryByRole('button', { name: /^suspend$/i }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: /^retire$/i }),
    ).not.toBeInTheDocument();
  });

  // The API 409s an unmanaged village (`not_procurement_managed`) — the card
  // hides the controls rather than offering a button that always fails.
  it('gives an unmanaged live village none of the three, even for admin/team', () => {
    renderWithNextIntl(
      <DeployCTA
        village={village({ onboardingStatus: 'live' })}
        canManageLifecycle
        isAdmin
      />,
    );

    expect(card()).toHaveAttribute('data-deploy-state', 'unmanaged_live');
    expect(
      screen.queryByRole('button', { name: /^suspend$/i }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: /^retire$/i }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: /^reactivate$/i }),
    ).not.toBeInTheDocument();
  });
});

describe('DeployCTA suspend / reactivate', () => {
  it('suspends after an inline confirm and shows the waiting note', async () => {
    const suspend = jest
      .mocked(suspendVillage)
      .mockResolvedValue({ village: undefined });
    const onDeployed = jest.fn();
    renderWithNextIntl(
      <DeployCTA
        village={village({ onboardingStatus: 'live', managed: true })}
        canManageLifecycle
        onDeployed={onDeployed}
      />,
    );

    await userEvent.click(screen.getByRole('button', { name: /^suspend$/i }));
    expect(
      screen.getByRole('button', { name: /yes, suspend/i }),
    ).toBeInTheDocument();

    await userEvent.click(
      screen.getByRole('button', { name: /yes, suspend/i }),
    );

    await waitFor(() => expect(suspend).toHaveBeenCalledWith('v1'));
    expect(
      await screen.findByText(/suspend requested.*waiting for procurement/i),
    ).toBeInTheDocument();
    expect(onDeployed).toHaveBeenCalledWith(undefined);
  });

  it('cancels the inline confirm without calling the route', async () => {
    const suspend = jest.mocked(suspendVillage);
    renderWithNextIntl(
      <DeployCTA
        village={village({ onboardingStatus: 'live', managed: true })}
        canManageLifecycle
      />,
    );

    await userEvent.click(screen.getByRole('button', { name: /^suspend$/i }));
    await userEvent.click(screen.getByRole('button', { name: /cancel/i }));

    expect(
      screen.queryByRole('button', { name: /yes, suspend/i }),
    ).not.toBeInTheDocument();
    expect(suspend).not.toHaveBeenCalled();
  });

  it('reactivates after an inline confirm', async () => {
    const reactivate = jest.mocked(reactivateVillage).mockResolvedValue({
      village: village({ onboardingStatus: 'suspended' }),
    });
    renderWithNextIntl(
      <DeployCTA
        village={village({ onboardingStatus: 'suspended' })}
        canManageLifecycle
      />,
    );

    await userEvent.click(
      screen.getByRole('button', { name: /^reactivate$/i }),
    );
    await userEvent.click(
      screen.getByRole('button', { name: /yes, reactivate/i }),
    );

    await waitFor(() => expect(reactivate).toHaveBeenCalledWith('v1'));
    expect(
      await screen.findByText(/reactivate requested.*waiting for procurement/i),
    ).toBeInTheDocument();
  });

  // A 202-with-warning is still a recorded request — handled like the deploy
  // path's own warning, not as an error.
  it('shows the network warning alongside the waiting note on a 202', async () => {
    const _suspend = jest.mocked(suspendVillage).mockResolvedValue({
      village: undefined,
      warning:
        'Procurement could not be reached. It will need to be confirmed manually.',
    });
    renderWithNextIntl(
      <DeployCTA
        village={village({ onboardingStatus: 'live', managed: true })}
        canManageLifecycle
      />,
    );

    await userEvent.click(screen.getByRole('button', { name: /^suspend$/i }));
    await userEvent.click(
      screen.getByRole('button', { name: /yes, suspend/i }),
    );

    expect(
      await screen.findByText(/could not be reached/i),
    ).toBeInTheDocument();
  });

  it('clears the waiting note once the refetched village carries the new status', async () => {
    const _suspend = jest
      .mocked(suspendVillage)
      .mockResolvedValue({ village: undefined });
    const { rerender } = renderWithNextIntl(
      <DeployCTA
        village={village({ onboardingStatus: 'live', managed: true })}
        canManageLifecycle
      />,
    );

    await userEvent.click(screen.getByRole('button', { name: /^suspend$/i }));
    await userEvent.click(
      screen.getByRole('button', { name: /yes, suspend/i }),
    );
    expect(await screen.findByText(/suspend requested/i)).toBeInTheDocument();

    rerender(
      <DeployCTA
        village={village({ onboardingStatus: 'suspended', managed: true })}
        canManageLifecycle
      />,
    );

    expect(screen.queryByText(/suspend requested/i)).not.toBeInTheDocument();
  });

  it('shows a 4xx error verbatim', async () => {
    const _suspend = jest
      .mocked(suspendVillage)
      .mockRejectedValue(
        new DeployVillageError(
          'Village must be live to suspend (status: suspended).',
          400,
          'suspend_precondition_failed',
        ),
      );
    renderWithNextIntl(
      <DeployCTA
        village={village({ onboardingStatus: 'live', managed: true })}
        canManageLifecycle
      />,
    );

    await userEvent.click(screen.getByRole('button', { name: /^suspend$/i }));
    await userEvent.click(
      screen.getByRole('button', { name: /yes, suspend/i }),
    );

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Village must be live to suspend (status: suspended).',
    );
  });
});

describe('DeployCTA retire', () => {
  it('opens a modal requiring the slug and rejects a mismatch', async () => {
    const retire = jest.mocked(retireVillage);
    renderWithNextIntl(
      <DeployCTA
        village={village({ onboardingStatus: 'live', managed: true })}
        canManageLifecycle
      />,
    );

    await userEvent.click(screen.getByRole('button', { name: /^retire$/i }));
    expect(
      screen.getByRole('heading', { name: /retire this village/i }),
    ).toBeInTheDocument();

    await userEvent.type(
      screen.getByLabelText(/type the slug to confirm/i),
      'not-the-slug',
    );
    await userEvent.click(
      screen.getByRole('button', { name: /yes, retire this village/i }),
    );

    expect(screen.getByText(/doesn't match/i)).toBeInTheDocument();
    expect(retire).not.toHaveBeenCalled();
  });

  it('retires once the typed slug matches', async () => {
    const retire = jest
      .mocked(retireVillage)
      .mockResolvedValue({ village: village({ onboardingStatus: 'live' }) });
    renderWithNextIntl(
      <DeployCTA
        village={village({ onboardingStatus: 'live', managed: true })}
        canManageLifecycle
      />,
    );

    await userEvent.click(screen.getByRole('button', { name: /^retire$/i }));
    await userEvent.type(
      screen.getByLabelText(/type the slug to confirm/i),
      'riverbank',
    );
    await userEvent.click(
      screen.getByRole('button', { name: /yes, retire this village/i }),
    );

    await waitFor(() => expect(retire).toHaveBeenCalledWith('v1', 'riverbank'));
    expect(
      await screen.findByText(/retire requested.*waiting for procurement/i),
    ).toBeInTheDocument();
  });

  it('offers Retire from the suspended state too', async () => {
    renderWithNextIntl(
      <DeployCTA
        village={village({ onboardingStatus: 'suspended' })}
        canManageLifecycle
      />,
    );

    expect(
      screen.getByRole('button', { name: /^retire$/i }),
    ).toBeInTheDocument();
  });
});

describe('DeployCTA reset deploy', () => {
  const resetButton = () =>
    screen.getByRole('button', { name: /reset deploy state/i });

  it('offers reset to an admin on an unmanaged in-progress village', () => {
    renderWithNextIntl(
      <DeployCTA
        village={village({ onboardingStatus: 'deploy_requested' })}
        isAdmin
      />,
    );

    expect(card()).toHaveAttribute('data-deploy-state', 'in_progress');
    expect(resetButton()).toBeEnabled();
    expect(
      screen.getByText(/procurement never received this deploy/i),
    ).toBeInTheDocument();
  });

  it('offers reset to an admin on an unmanaged failed village', () => {
    renderWithNextIntl(
      <DeployCTA village={village({ onboardingStatus: 'failed' })} isAdmin />,
    );

    expect(card()).toHaveAttribute('data-deploy-state', 'failed');
    expect(resetButton()).toBeEnabled();
  });

  it('hides reset for a managed village', () => {
    renderWithNextIntl(
      <DeployCTA
        village={village({
          onboardingStatus: 'deploy_requested',
          managed: true,
        })}
        isAdmin
      />,
    );

    expect(
      screen.queryByRole('button', { name: /reset deploy state/i }),
    ).not.toBeInTheDocument();
  });

  it('hides reset for a non-admin', () => {
    renderWithNextIntl(
      <DeployCTA village={village({ onboardingStatus: 'failed' })} canDeploy />,
    );

    expect(
      screen.queryByRole('button', { name: /reset deploy state/i }),
    ).not.toBeInTheDocument();
  });

  it('hides reset outside in_progress/failed', () => {
    renderWithNextIntl(<DeployCTA village={village()} isAdmin />);

    expect(
      screen.queryByRole('button', { name: /reset deploy state/i }),
    ).not.toBeInTheDocument();
  });

  it('confirms inline before calling the reset route, then reports the reset village', async () => {
    const resetDeploy = jest
      .mocked(resetVillageDeploy)
      .mockResolvedValue(village({ onboardingStatus: 'subscribed' }));
    const onDeployed = jest.fn();

    renderWithNextIntl(
      <DeployCTA
        village={village({ onboardingStatus: 'failed' })}
        isAdmin
        onDeployed={onDeployed}
      />,
    );

    await userEvent.click(resetButton());
    // No typed slug — a plain confirm button appears, and the route has not
    // been called yet.
    expect(resetDeploy).not.toHaveBeenCalled();
    const confirmButton = screen.getByRole('button', {
      name: /yes, reset deploy state/i,
    });

    await userEvent.click(confirmButton);

    await waitFor(() => expect(resetDeploy).toHaveBeenCalledWith('v1'));
    await waitFor(() =>
      expect(onDeployed).toHaveBeenCalledWith(
        expect.objectContaining({ onboardingStatus: 'subscribed' }),
      ),
    );
  });

  it('lets the admin cancel out of the inline confirm without calling the route', async () => {
    const resetDeploy = jest.mocked(resetVillageDeploy);

    renderWithNextIntl(
      <DeployCTA village={village({ onboardingStatus: 'failed' })} isAdmin />,
    );

    await userEvent.click(resetButton());
    await userEvent.click(screen.getByRole('button', { name: /cancel/i }));

    expect(resetDeploy).not.toHaveBeenCalled();
    expect(resetButton()).toBeInTheDocument();
  });

  it('shows a 409 reset_deploy_not_allowed message verbatim', async () => {
    const _resetDeploy = jest
      .mocked(resetVillageDeploy)
      .mockRejectedValue(
        new DeployVillageError(
          'Village is managed by procurement.',
          409,
          'reset_deploy_not_allowed',
        ),
      );

    renderWithNextIntl(
      <DeployCTA village={village({ onboardingStatus: 'failed' })} isAdmin />,
    );

    await userEvent.click(resetButton());
    await userEvent.click(
      screen.getByRole('button', { name: /yes, reset deploy state/i }),
    );

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Village is managed by procurement.',
    );
  });

  it('shows a 403 message verbatim', async () => {
    const _resetDeploy = jest
      .mocked(resetVillageDeploy)
      .mockRejectedValue(
        new DeployVillageError('Must be admin to reset a village deploy.', 403),
      );

    renderWithNextIntl(
      <DeployCTA village={village({ onboardingStatus: 'failed' })} isAdmin />,
    );

    await userEvent.click(resetButton());
    await userEvent.click(
      screen.getByRole('button', { name: /yes, reset deploy state/i }),
    );

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Must be admin to reset a village deploy.',
    );
  });
});
