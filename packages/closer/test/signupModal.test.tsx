import React from 'react';

import SignupModal from '../components/SignupModal';

import { act, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { userExists } from '../utils/auth';
import { subscribe } from '../utils/newsletter';
import { renderWithProviders } from './utils';

jest.mock('../utils/auth', () => ({
  ...jest.requireActual('../utils/auth'),
  userExists: jest.fn(),
}));
jest.mock('../utils/newsletter', () => ({ subscribe: jest.fn() }));

const consentBox = () =>
  screen.getByLabelText(/i agree to be contacted via email/i);
const continueButton = () => screen.getByRole('button', { name: 'Continue' });

const renderAndTypeEmail = async () => {
  const user = userEvent.setup();
  renderWithProviders(
    <SignupModal isOpen onClose={jest.fn()} onSuccess={jest.fn()} />,
  );
  // The wallet provider remounts its children once it has loaded.
  await act(async () => {
    await Promise.resolve();
  });
  await user.type(screen.getByPlaceholderText(/email|@/i), 'ada@example.com');
  return user;
};

describe('SignupModal email consent', () => {
  const flag = process.env.NEXT_PUBLIC_FEATURE_SIGNUP_SUBSCRIBE;

  beforeEach(() => {
    jest.clearAllMocks();
    process.env.NEXT_PUBLIC_FEATURE_SIGNUP_SUBSCRIBE = 'true';
    (userExists as jest.Mock).mockResolvedValue({ doesUserExist: false });
    (subscribe as jest.Mock).mockResolvedValue({ status: 'ok' });
  });

  afterAll(() => {
    if (flag === undefined)
      delete process.env.NEXT_PUBLIC_FEATURE_SIGNUP_SUBSCRIBE;
    else process.env.NEXT_PUBLIC_FEATURE_SIGNUP_SUBSCRIBE = flag;
  });

  it('starts unticked and continues without subscribing', async () => {
    const user = await renderAndTypeEmail();

    expect(consentBox()).not.toBeChecked();
    expect(continueButton()).toBeEnabled();
    await user.click(continueButton());

    expect(
      await screen.findByText(/complete your registration/i),
    ).toBeInTheDocument();
    expect(subscribe).not.toHaveBeenCalled();
  });

  it('subscribes once the box is ticked', async () => {
    const user = await renderAndTypeEmail();

    await user.click(consentBox());
    await user.click(continueButton());

    await waitFor(() =>
      expect(subscribe).toHaveBeenCalledWith(
        expect.objectContaining({ email: 'ada@example.com' }),
      ),
    );
    expect(
      await screen.findByText(/email subscribed successfully/i),
    ).toBeInTheDocument();
    expect(
      await screen.findByText(
        /complete your registration/i,
        {},
        { timeout: 3000 },
      ),
    ).toBeInTheDocument();
  });
});
