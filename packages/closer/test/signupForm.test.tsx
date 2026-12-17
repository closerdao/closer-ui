import { useRouter } from 'next/router';

import React from 'react';

import SignupForm from '../components/SignupForm';

import { act, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { signup, userExists } from '../utils/auth';
import { renderWithProviders } from './utils';

jest.mock('../utils/auth', () => ({
  ...jest.requireActual('../utils/auth'),
  signup: jest.fn(),
  userExists: jest.fn(),
}));

// WalletProvider dynamically imports its Reown implementation and swaps it in,
// which remounts everything below it. Let that land before touching the form,
// or the remount wipes whatever was just typed or toggled.
const renderSignupForm = async () => {
  renderWithProviders(<SignupForm />);
  await act(async () => {
    await Promise.resolve();
  });
};

const fillAccountForm = async (
  user: ReturnType<typeof userEvent.setup>,
  password = 'sup3rsecret',
) => {
  await user.type(screen.getByLabelText('Name'), 'Ada Lovelace');
  await user.type(screen.getByLabelText('Email'), 'ada@example.com');
  await user.type(screen.getByLabelText('Password'), password);
};

describe('SignupForm', () => {
  beforeEach(() => {
    sessionStorage.clear();
    localStorage.clear();
  });

  it('collects name, email and password on a single screen', async () => {
    await renderSignupForm();

    expect(screen.getByLabelText('Name')).toBeInTheDocument();
    expect(screen.getByLabelText('Email')).toBeInTheDocument();
    expect(screen.getByLabelText('Password')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^sign up$/i })).toBeDisabled();
  });

  it('states the password rules up front instead of failing on submit', async () => {
    const user = userEvent.setup();
    await renderSignupForm();

    expect(
      screen.getByText(
        /at least 5 characters, with one letter and one number/i,
      ),
    ).toBeInTheDocument();

    await fillAccountForm(user, 'nodigits');

    // A password that cannot pass validation never gets to cost a round trip.
    expect(screen.getByRole('button', { name: /^sign up$/i })).toBeDisabled();
  });

  it('enables signup once every field is valid', async () => {
    const user = userEvent.setup();
    await renderSignupForm();

    await fillAccountForm(user);

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /^sign up$/i })).toBeEnabled();
    });
  });

  describe('email consent', () => {
    const consentBox = () =>
      screen.getByLabelText(/i agree to be contacted via email/i);
    const sentConsent = () =>
      (signup as jest.Mock).mock.calls.map(([input]) => input.emailConsent);

    beforeEach(() => {
      jest.clearAllMocks();
      (userExists as jest.Mock).mockResolvedValue({ doesUserExist: false });
      (signup as jest.Mock).mockRejectedValue(new Error('stop here'));
    });

    it('starts unticked and signs up without it', async () => {
      const user = userEvent.setup();
      await renderSignupForm();

      expect(consentBox()).not.toBeChecked();

      await fillAccountForm(user);
      await user.click(screen.getByRole('button', { name: /^sign up$/i }));

      await waitFor(() => expect(sentConsent()).toEqual([false]));
    });

    it('signs up with consent once the box is ticked', async () => {
      const user = userEvent.setup();
      await renderSignupForm();

      await fillAccountForm(user);
      await user.click(consentBox());
      expect(consentBox()).toBeChecked();
      await user.click(screen.getByRole('button', { name: /^sign up$/i }));

      await waitFor(() => expect(sentConsent()).toEqual([true]));
    });
  });

  it('reveals the password on request', async () => {
    const user = userEvent.setup();
    await renderSignupForm();

    expect(screen.getByLabelText('Password')).toHaveAttribute(
      'type',
      'password',
    );

    await user.click(screen.getByRole('button', { name: /^show$/i }));

    expect(screen.getByLabelText('Password')).toHaveAttribute('type', 'text');
  });

  it('shows the optional profile step as skippable', async () => {
    sessionStorage.setItem('signup_step', 'profile');
    await renderSignupForm();

    await waitFor(() => {
      expect(
        screen.getByText(/anything you'd like us to know/i),
      ).toBeInTheDocument();
    });
    expect(screen.getByRole('button', { name: /skip for now/i })).toBeEnabled();
  });

  it('keeps users of the previous numbered flow on the profile step', async () => {
    sessionStorage.setItem('signup_step', '3');
    await renderSignupForm();

    await waitFor(() => {
      expect(
        screen.getByText(/anything you'd like us to know/i),
      ).toBeInTheDocument();
    });
  });

  it('sends users who were mid account creation back to the single form', async () => {
    sessionStorage.setItem('signup_step', '2');
    await renderSignupForm();

    await waitFor(() => {
      expect(screen.getByLabelText('Name')).toBeInTheDocument();
    });
  });

  it('keeps the whole booking URL in the sign-in link', async () => {
    const back = '/stay/create?start=2026-10-21&end=2026-10-23&adults=1';
    const router = useRouter();
    (useRouter as jest.Mock).mockReturnValue({ ...router, query: { back } });
    await renderSignupForm();
    (useRouter as jest.Mock).mockReturnValue(router);

    const href = screen.getByTestId('login-link').getAttribute('href') ?? '';
    expect(new URL(href, 'http://x').searchParams.get('back')).toBe(back);
  });

  describe('with an invite token', () => {
    const signupButton = () =>
      screen.getByRole('button', { name: /^sign up$/i });
    const sentTokens = () =>
      (signup as jest.Mock).mock.calls.map(([input]) => input.signup_token);
    let router: ReturnType<typeof useRouter>;

    beforeEach(() => {
      jest.clearAllMocks();
      router = useRouter();
      (useRouter as jest.Mock).mockReturnValue({
        ...router,
        query: { signup_token: 'invite.token' },
      });
      (userExists as jest.Mock).mockResolvedValue({ doesUserExist: false });
    });

    afterEach(() => {
      (useRouter as jest.Mock).mockReturnValue(router);
    });

    it('asks once more and then signs up without an invite that was refused', async () => {
      const user = userEvent.setup();
      (signup as jest.Mock).mockRejectedValue(new Error('jwt expired'));
      await renderSignupForm();
      await fillAccountForm(user);

      await user.click(signupButton());

      expect(
        await screen.findByText(/please press sign up again/i),
      ).toBeInTheDocument();
      expect(sentTokens()).toEqual(['invite.token']);

      await user.click(signupButton());

      await waitFor(() => expect(signup).toHaveBeenCalledTimes(2));
      expect(sentTokens()).toEqual(['invite.token', undefined]);
    });

    it('keeps the invite after any other failure, without a second request', async () => {
      const user = userEvent.setup();
      (signup as jest.Mock).mockRejectedValue(
        new Error('Turnstile verification failed.'),
      );
      await renderSignupForm();
      await fillAccountForm(user);

      await user.click(signupButton());

      expect(
        await screen.findByText('Turnstile verification failed.'),
      ).toBeInTheDocument();
      expect(signup).toHaveBeenCalledTimes(1);

      await user.click(signupButton());

      await waitFor(() => expect(signup).toHaveBeenCalledTimes(2));
      expect(sentTokens()).toEqual(['invite.token', 'invite.token']);
    });
  });
});
