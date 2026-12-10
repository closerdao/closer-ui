import { useRouter } from 'next/router';

import { act, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { WalletProvider } from '../../../contexts/wallet';
import { renderWithNextIntl } from '../../../test/utils';
import { fetchListing } from '../../../utils/listings';
import { claimStayAsFriend, getStay } from '../../../utils/stays.api';
import { resendEmailVerification } from '../../../utils/user';
import StayCheckoutPage from './stayCheckoutPage';

jest.mock('../../../utils/stays.api', () => ({
  ...jest.requireActual('../../../utils/stays.api'),
  getStay: jest.fn(),
  claimStayAsFriend: jest.fn(),
  updateStayOptions: jest.fn(),
}));

jest.mock('../../../utils/user', () => ({
  ...jest.requireActual('../../../utils/user'),
  resendEmailVerification: jest.fn(),
}));

jest.mock('../../../utils/listings', () => ({
  fetchListing: jest.fn(),
}));

jest.mock('../../../utils/metrics', () => ({
  ...jest.requireActual('../../../utils/metrics'),
  logMetric: jest.fn(),
}));

let mockUser: Record<string, unknown> | null = {};
const mockRefetchUser = jest.fn();

jest.mock('../../../contexts/auth', () => ({
  useAuth: () => ({
    isAuthenticated: !!mockUser,
    user: mockUser,
    isLoading: false,
    refetchUser: mockRefetchUser,
  }),
}));

const stay = {
  _id: 'stay-1',
  status: 'draft',
  listing: 'listing-1',
  start: '2026-11-01T10:00:00.000Z',
  end: '2026-11-03T10:00:00.000Z',
  duration: 2,
  adults: 1,
  children: 0,
  infants: 0,
  createdBy: 'booker-1',
  managedBy: ['booker-1'],
  isFriendsBooking: true,
  friendEmails: ['friend@example.com'],
};

const apiError = (status: number, message: string) =>
  Object.assign(new Error(message), {
    response: { status, data: { error: message } },
  });

const routerPush = jest.fn();

const renderCheckout = (query: Record<string, string>) => {
  jest.mocked(useRouter).mockReturnValue({
    query: { slug: 'stay-1', ...query },
    asPath: `/stay/create/stay-1${query.isFriend ? '?isFriend=true' : ''}`,
    isReady: true,
    push: routerPush,
  } as any);
  return renderWithNextIntl(
    <WalletProvider>
      <StayCheckoutPage
        bookingSettings={{ enabled: true } as any}
        generalConfig={null}
        volunteerConfig={null}
        foodOptions={[]}
      />
    </WalletProvider>,
  );
};

describe('/stay/create/[id] friends booking', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (fetchListing as jest.Mock).mockResolvedValue({
      _id: 'listing-1',
      name: 'Cabin',
      priceDuration: 'night',
      photos: [],
    });
  });

  const dietSelect = () => screen.queryByText('Dietary Preferences?');

  it("keeps the booker's profile out of it, but not the host note", async () => {
    mockUser = { _id: 'booker-1', email: 'booker@example.com' };
    (getStay as jest.Mock).mockResolvedValue(stay);
    renderCheckout({});

    expect(await screen.findByText('2 nights')).toBeInTheDocument();
    expect(dietSelect()).not.toBeInTheDocument();
    expect(screen.getByLabelText('Notes for your host')).toBeInTheDocument();
  });

  it('still asks a guest booking for themselves', async () => {
    mockUser = { _id: 'booker-1', email: 'booker@example.com' };
    (getStay as jest.Mock).mockResolvedValue({
      ...stay,
      isFriendsBooking: false,
    });
    renderCheckout({});

    expect(await screen.findByText('2 nights')).toBeInTheDocument();
    expect(dietSelect()).toBeInTheDocument();
  });

  it('asks a friend who opens the stay without the invite flag', async () => {
    mockUser = { _id: 'friend-1', email: 'friend@example.com' };
    (getStay as jest.Mock).mockResolvedValue({
      ...stay,
      managedBy: ['booker-1', 'friend-1'],
    });
    renderCheckout({});

    expect(await screen.findByText('2 nights')).toBeInTheDocument();
    expect(dietSelect()).toBeInTheDocument();
  });

  it('brings a signed-out visitor back to the stay after logging in', async () => {
    mockUser = null;
    renderCheckout({ isFriend: 'true' });
    // WalletProvider swaps in its implementation and remounts the page once.
    await act(async () => {
      await Promise.resolve();
    });

    await userEvent.click(
      await screen.findByRole('button', { name: 'Sign in' }),
    );

    expect(routerPush).toHaveBeenCalledWith(
      `/login?back=${encodeURIComponent('/stay/create/stay-1?isFriend=true')}`,
    );
  });

  describe('invite link', () => {
    let claimed = false;

    beforeEach(() => {
      mockUser = {
        _id: 'friend-1',
        email: 'friend@example.com',
        email_verified: false,
      };
      claimed = false;
      // Readable only once claimed: the page loads again when its providers remount.
      (getStay as jest.Mock).mockImplementation(async () => {
        if (!claimed) throw apiError(401, 'Unauthorized');
        return stay;
      });
    });

    it('asks a friend to confirm their email and mails a link back to this stay', async () => {
      (claimStayAsFriend as jest.Mock).mockRejectedValue(
        apiError(412, 'Verify your email to claim this stay.'),
      );
      (resendEmailVerification as jest.Mock).mockResolvedValue(undefined);
      renderCheckout({ isFriend: 'true' });

      await userEvent.click(
        await screen.findByRole('button', { name: 'Send the email again' }),
      );

      expect(resendEmailVerification).toHaveBeenCalledWith(
        '/stay/create/stay-1?isFriend=true',
      );
      expect(await screen.findByRole('status')).toHaveTextContent(
        'Email sent.',
      );
    });

    it('shows why the mail could not be sent', async () => {
      (claimStayAsFriend as jest.Mock).mockRejectedValue(
        apiError(412, 'Verify your email to claim this stay.'),
      );
      (resendEmailVerification as jest.Mock).mockRejectedValue(
        apiError(429, 'Too many requests, try again later.'),
      );
      renderCheckout({ isFriend: 'true' });

      await userEvent.click(
        await screen.findByRole('button', { name: 'Send the email again' }),
      );

      expect(
        await screen.findByText('Too many requests, try again later.'),
      ).toBeInTheDocument();
      expect(
        screen.getByRole('button', { name: 'Send the email again' }),
      ).toBeInTheDocument();
    });

    it('joins the stay once the email is confirmed', async () => {
      (claimStayAsFriend as jest.Mock).mockImplementation(async () => {
        if (!mockUser?.email_verified) {
          throw apiError(412, 'Verify your email to claim this stay.');
        }
        claimed = true;
        return stay;
      });
      const view = renderCheckout({ isFriend: 'true' });
      expect(
        await screen.findByText('Confirm your email first'),
      ).toBeInTheDocument();

      mockUser = { ...mockUser, email_verified: true };
      view.rerender(
        <WalletProvider>
          <StayCheckoutPage
            bookingSettings={{ enabled: true } as any}
            generalConfig={null}
            volunteerConfig={null}
            foodOptions={[]}
          />
        </WalletProvider>,
      );

      expect(await screen.findByText('2 nights')).toBeInTheDocument();
    });

    it('joins the stay when the resend finds the email already confirmed', async () => {
      (claimStayAsFriend as jest.Mock).mockImplementation(async () => {
        if (!mockRefetchUser.mock.calls.length) {
          throw apiError(412, 'Verify your email to claim this stay.');
        }
        claimed = true;
        return stay;
      });
      (resendEmailVerification as jest.Mock).mockRejectedValue(
        apiError(400, 'Your email is already verified.'),
      );
      renderCheckout({ isFriend: 'true' });

      await userEvent.click(
        await screen.findByRole('button', { name: 'Send the email again' }),
      );

      expect(await screen.findByText('2 nights')).toBeInTheDocument();
      expect(mockRefetchUser).toHaveBeenCalled();
    });

    it('keeps the switch-account view for someone not on the invite', async () => {
      (claimStayAsFriend as jest.Mock).mockRejectedValue(
        apiError(403, 'This stay has no invitation for you.'),
      );
      renderCheckout({ isFriend: 'true' });

      expect(
        await screen.findByRole('button', {
          name: 'Log in with another account',
        }),
      ).toBeInTheDocument();
    });

    it('shows the server message when the stay has no free place', async () => {
      (claimStayAsFriend as jest.Mock).mockRejectedValue(
        apiError(400, 'This stay is booked for 1 adult and has no free place.'),
      );
      renderCheckout({ isFriend: 'true' });

      expect(
        await screen.findByText(
          'This stay is booked for 1 adult and has no free place.',
        ),
      ).toBeInTheDocument();
      expect(
        screen.queryByText('This invitation is not for this account'),
      ).not.toBeInTheDocument();
    });
  });
});
