import React from 'react';

import SignupForm from '../components/SignupForm';

import { act, screen } from '@testing-library/react';

import { renderWithProviders } from './utils';

const INSTAGRAM_IOS =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 337.0.3.23.54 (iPhone15,3; iOS 17_5; en_US; en; scale=3.00; 1290x2796; 615218633)';
const SAFARI_IOS =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1';

const userAgentSpy = jest.spyOn(navigator, 'userAgent', 'get');

const renderSignupFormAs = async (userAgent: string) => {
  userAgentSpy.mockReturnValue(userAgent);
  renderWithProviders(<SignupForm />);
  await act(async () => {
    await Promise.resolve();
  });
};

describe('Google sign-in in embedded app browsers', () => {
  const firebaseConfig = process.env.NEXT_PUBLIC_FIREBASE_CONFIG;

  beforeEach(() => {
    process.env.NEXT_PUBLIC_FIREBASE_CONFIG = '{}';
  });

  afterEach(() => {
    process.env.NEXT_PUBLIC_FIREBASE_CONFIG = firebaseConfig;
    userAgentSpy.mockReset();
  });

  it('replaces the Google button with a notice inside Instagram and keeps email signup', async () => {
    await renderSignupFormAs(INSTAGRAM_IOS);

    expect(
      screen.queryByRole('button', { name: /sign in with google/i }),
    ).not.toBeInTheDocument();
    expect(screen.getByTestId('in-app-browser-notice')).toHaveTextContent(
      /doesn't work in this app's built-in browser/i,
    );
    expect(screen.getByLabelText('Email')).toBeInTheDocument();
    expect(screen.getByLabelText('Password')).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: /^sign up$/i }),
    ).toBeInTheDocument();
  });

  it('offers the Google button in a regular browser', async () => {
    await renderSignupFormAs(SAFARI_IOS);

    expect(
      screen.getByRole('button', { name: /sign in with google/i }),
    ).toBeInTheDocument();
    expect(
      screen.queryByTestId('in-app-browser-notice'),
    ).not.toBeInTheDocument();
  });
});
