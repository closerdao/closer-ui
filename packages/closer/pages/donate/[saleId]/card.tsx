import Head from 'next/head';
import { useRouter } from 'next/router';

import { useEffect, useMemo, useState } from 'react';

import { Elements } from '@stripe/react-stripe-js';

import DonateCheckoutForm from '../../../components/Donate/DonateCheckoutForm';
import DonationSummary from '../../../components/Donate/DonationSummary';
import {
  BackButton,
  Button,
  ErrorMessage,
  Heading,
  Information,
  Spinner,
} from '../../../components/ui';

import { useTranslations } from 'next-intl';

import { useAuth } from '../../../contexts/auth';
import { useConfig } from '../../../hooks/useConfig';
import { useLivePaymentConfig } from '../../../hooks/useLivePaymentConfig';
import { getCachedConfig } from '../../../utils/cachedConfig.helpers';
import {
  type StoredDonationCard,
  readDonationSession,
} from '../../../utils/donationSessionStorage';
import {
  formatPageTitle,
  resolvePlatformName,
} from '../../../utils/platformName';
import { chargeAccountFromCache } from '../../../utils/stripeAccounts';
import {
  createStripePromise,
  isCardPaymentReady,
} from '../../../utils/stripeConnect.helpers';

function DonateCardPage() {
  const t = useTranslations();
  const router = useRouter();
  const { saleId } = router.query;
  const id = typeof saleId === 'string' ? saleId : '';
  const { user, isAuthenticated, isLoading: isAuthLoading } = useAuth();
  const defaultConfig = useConfig();
  const generalConfig = getCachedConfig('general');
  const platformName = resolvePlatformName(generalConfig, defaultConfig);
  const paymentConfig = useLivePaymentConfig();
  const routed = chargeAccountFromCache(paymentConfig, 'donations');
  const [session, setSession] = useState<
    StoredDonationCard | null | 'loading' | 'missing'
  >('loading');
  const sessionAccountId =
    session && session !== 'loading' && session !== 'missing'
      ? session.result.stripeAccountId
      : undefined;
  const accountId = sessionAccountId || routed.accountId;
  const cardPaymentReady = isCardPaymentReady(paymentConfig, accountId);
  const stripePromise = useMemo(
    () => createStripePromise(paymentConfig, accountId),
    [paymentConfig, accountId],
  );

  useEffect(() => {
    if (!router.isReady || isAuthLoading) return;
    if (!isAuthenticated) {
      router.push(`/login?back=${encodeURIComponent(router.asPath)}`);
      return;
    }
    if (!id) {
      setSession('missing');
      return;
    }
    const stored = readDonationSession(id);
    if (!stored || stored.kind !== 'card') {
      setSession('missing');
      return;
    }
    setSession(stored);
  }, [
    router,
    router.isReady,
    router.asPath,
    id,
    isAuthenticated,
    isAuthLoading,
  ]);

  const cardPayload =
    session && typeof session === 'object' && session.kind === 'card'
      ? session
      : null;
  const amount = cardPayload?.amount ?? 0;

  const handlePaid = () => {
    if (!cardPayload) return;
    router.push(`/sale/${encodeURIComponent(cardPayload.result.saleId)}`);
  };

  if (!router.isReady || isAuthLoading || session === 'loading') {
    return (
      <div className="w-full max-w-screen-sm mx-auto p-8 flex justify-center">
        <Spinner />
      </div>
    );
  }

  if (!isAuthenticated) {
    return null;
  }

  if (session === 'missing' || !cardPayload) {
    return (
      <div className="w-full max-w-screen-sm mx-auto p-8 flex flex-col gap-4">
        <Head>
          <title>{formatPageTitle(t('donate_page_title'), platformName)}</title>
        </Head>
        <ErrorMessage error={t('donate_session_missing')} />
        <Button onClick={() => router.push('/donate')}>
          {t('donate_change_donation')}
        </Button>
      </div>
    );
  }

  if (!cardPaymentReady) {
    return (
      <div className="w-full max-w-screen-sm mx-auto p-8 flex flex-col gap-4">
        <Head>
          <title>
            {formatPageTitle(t('donate_card_head_title'), platformName)}
          </title>
        </Head>
        <Information>{t('stay_create_card_unavailable')}</Information>
        <Button onClick={() => router.push('/donate')}>
          {t('donate_change_donation')}
        </Button>
      </div>
    );
  }

  return (
    <>
      <Head>
        <title>
          {formatPageTitle(t('donate_card_head_title'), platformName)}
        </title>
      </Head>

      <div className="w-full max-w-screen-sm mx-auto p-8 flex flex-col gap-6">
        <BackButton
          handleClick={() =>
            router.push(`/donate?amount=${amount}&method=card`)
          }
        >
          {t('buttons_back')}
        </BackButton>

        <p className="text-xs font-medium text-gray-500 uppercase tracking-wide">
          {t('donate_step_label', { current: 2, total: 2 })}
        </p>
        <Heading level={1} className="mb-0">
          {t('donate_card_head_title')}
        </Heading>

        <p className="text-sm font-semibold text-gray-900 pb-2 border-b border-gray-200">
          {t('donate_payment_summary_title')}
        </p>
        <DonationSummary amount={amount} />

        <Elements key={accountId || 'default'} stripe={stripePromise}>
          <DonateCheckoutForm
            clientSecret={cardPayload.result.clientSecret}
            saleId={cardPayload.result.saleId}
            paymentIntentId={cardPayload.result.paymentIntentId}
            userEmail={user?.email}
            amount={amount}
            metricAmount={amount}
            onPaid={handlePaid}
          />
        </Elements>
      </div>
    </>
  );
}

export default DonateCardPage;
