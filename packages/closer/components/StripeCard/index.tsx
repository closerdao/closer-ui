import {
  type ReactNode,
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from 'react';

import {
  CardElement,
  type CardElementProps,
  Elements,
} from '@stripe/react-stripe-js';
import type { Stripe } from '@stripe/stripe-js';

import { useTranslations } from 'next-intl';

import { posthog } from '../../utils/posthog';
import { createStripePromise } from '../../utils/stripeConnect.helpers';
import { Button, ErrorMessage } from '../ui';

/** Set only while Stripe.js has failed to load. */
const RetryContext = createContext<(() => void) | null>(null);

interface StripeElementsProps {
  accountId: string | null;
  children: ReactNode;
}

/** `Elements` for a connected account; give it a `key` per account. */
export const StripeElements = ({
  accountId,
  children,
}: StripeElementsProps) => {
  const [stripe, setStripe] = useState<Stripe | null>(null);
  const [hasFailed, setHasFailed] = useState(false);

  const load = useCallback(() => {
    setHasFailed(false);
    createStripePromise(accountId)?.then(setStripe, (error) => {
      setHasFailed(true);
      posthog.captureException(error);
    });
  }, [accountId]);

  useEffect(load, [load]);

  return (
    <RetryContext.Provider value={hasFailed ? load : null}>
      <Elements stripe={stripe}>{children}</Elements>
    </RetryContext.Provider>
  );
};

/** The card field, or a message and a retry when Stripe.js could not load. */
export const StripeCardElement = (props: CardElementProps) => {
  const t = useTranslations();
  const retry = useContext(RetryContext);

  if (!retry) return <CardElement {...props} />;

  return (
    <div className="mb-4">
      <ErrorMessage error={t('checkout_card_form_load_failed')} />
      <Button type="button" variant="secondary" onClick={retry}>
        {t('checkout_card_form_retry')}
      </Button>
    </div>
  );
};
