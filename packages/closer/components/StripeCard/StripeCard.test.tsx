import { fireEvent, render, screen, waitFor } from '@testing-library/react';

import { StripeCardElement, StripeElements } from './index';

jest.mock('next-intl', () => ({
  useTranslations: () => (key: string) => key,
}));
jest.mock('../../utils/posthog', () => ({
  posthog: { captureException: jest.fn() },
}));

const MESSAGE = 'checkout_card_form_load_failed';
const RETRY = 'checkout_card_form_retry';

const stripeScripts = () =>
  document.querySelectorAll('script[src^="https://js.stripe.com"]');

const mount = jest.fn();
const element = {
  mount,
  on: jest.fn(),
  off: jest.fn(),
  update: jest.fn(),
  destroy: jest.fn(),
};
const Stripe = jest.fn(() => ({
  elements: () => ({ create: () => element, getElement: () => element }),
  createToken: jest.fn(),
  createPaymentMethod: jest.fn(),
  confirmCardPayment: jest.fn(),
}));

// The real Stripe packages run here: their own caching is what a retry has to get past.
describe('StripeCardElement', () => {
  const publishableKey = process.env.NEXT_PUBLIC_PLATFORM_STRIPE_PUB_KEY;
  beforeAll(() => {
    process.env.NEXT_PUBLIC_PLATFORM_STRIPE_PUB_KEY = 'pk_test';
  });
  afterAll(() => {
    process.env.NEXT_PUBLIC_PLATFORM_STRIPE_PUB_KEY = publishableKey;
    Reflect.deleteProperty(window, 'Stripe');
  });

  it('explains a failed load, and a retry fetches Stripe.js again and mounts the card', async () => {
    const onSubmit = jest.fn((event) => event.preventDefault());
    render(
      <form onSubmit={onSubmit}>
        <StripeElements accountId="acct_1">
          <StripeCardElement />
        </StripeElements>
      </form>,
    );
    expect(screen.queryByText(MESSAGE)).toBeNull();

    fireEvent.error(stripeScripts()[0]);
    expect(await screen.findByText(MESSAGE)).toBeInTheDocument();
    expect(stripeScripts()).toHaveLength(0);

    // A blocker can answer with an empty script: it loads, but brings no Stripe.
    fireEvent.click(screen.getByRole('button', { name: RETRY }));
    expect(screen.queryByText(MESSAGE)).toBeNull();
    fireEvent.load(stripeScripts()[0]);
    expect(await screen.findByText(MESSAGE)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: RETRY }));
    expect(stripeScripts()).toHaveLength(1);
    Object.assign(window, { Stripe });
    fireEvent.load(stripeScripts()[0]);

    await waitFor(() => expect(mount).toHaveBeenCalledTimes(1));
    expect(Stripe).toHaveBeenCalledWith('pk_test', { stripeAccount: 'acct_1' });
    expect(screen.queryByText(MESSAGE)).toBeNull();
    expect(onSubmit).not.toHaveBeenCalled();
  });
});
