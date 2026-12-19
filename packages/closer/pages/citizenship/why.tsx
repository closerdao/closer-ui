import Head from 'next/head';
import { useRouter } from 'next/router';

import { useEffect, useState } from 'react';

import CitizenWhy from '../../components/CitizenWhy';
import {
  Button,
  ErrorMessage,
  Heading,
  ProgressBar,
} from '../../components/ui';

import { NextPage } from 'next';
import { useTranslations } from 'next-intl';

import { SUBSCRIPTION_CITIZEN_STEPS } from '../../constants';
import { useAuth } from '../../contexts/auth';
import { useConfig } from '../../hooks/useConfig';
import { CitizenshipConfig } from '../../types/api';
import { CitizenApplication } from '../../types/subscriptions';
import { getCachedConfig } from '../../utils/cachedConfig.helpers';
import { saveCitizenWhy } from '../../utils/citizenship';
import { isFeatureEnabled } from '../../utils/featureRegistry';
import { logMetric } from '../../utils/metrics';
import PageNotFound from '../not-found';

const CitizenWhyPage: NextPage = () => {
  const citizenshipConfig = getCachedConfig(
    'citizenship',
  ) as CitizenshipConfig | null;
  const t = useTranslations();
  const { isLoading, user, refetchUser } = useAuth();
  const { PLATFORM_NAME } = useConfig();

  const router = useRouter();

  const isCitizenshipEnabled = isFeatureEnabled('citizenship', {
    citizenship: citizenshipConfig,
  });
  const isMember = user?.roles?.includes('member');

  const citizenshipStatus = user?.citizenship?.status;
  const userCitizenshipWhy = user?.citizenship?.why;
  const hasSubmittedWhy = Boolean(userCitizenshipWhy);

  const [saveError, setSaveError] = useState<unknown>(null);
  const [application, setApplication] = useState<CitizenApplication>({
    ownsRequiredTokens: false,
    why: userCitizenshipWhy || '',
    hasSelectedTokenIntent: false,
    intent: {
      iWantToApply: false,
      iWantToBuyTokens: false,
      iWantToFinanceTokens: false,
    },
  });

  const renderUserMessage = () => {
    if (!citizenshipStatus) return null;
    let message = null;
    switch (citizenshipStatus) {
      case 'pending-payment':
        message = t('subscriptions_citizen_pending_payment');
        break;
      case 'cancelled':
        message = t('subscriptions_citizen_cancelled');
        break;
      case 'paid':
        message = t('subscriptions_citizen_paid');
        break;
      case 'completed':
        message = t('subscriptions_citizen_completed');
        break;
      default:
        message = null;
        break;
    }
    return <div className="bg-yellow-100 py-2 px-3 rounded-md">{message}</div>;
  };

  useEffect(() => {
    if (!isLoading && !user) {
      router.push(`/signup?back=${router.asPath}`);
      return;
    }

    if (isLoading || !user?._id) {
      return;
    }

    if (!citizenshipStatus && (hasSubmittedWhy || isMember)) {
      router.replace('/citizenship/validation');
    }
  }, [user, isLoading, citizenshipStatus, hasSubmittedWhy, isMember, router]);

  useEffect(() => {
    if (userCitizenshipWhy && !application.why) {
      setApplication((prev) => ({
        ...prev,
        why: userCitizenshipWhy,
      }));
    }
  }, [userCitizenshipWhy, application.why]);

  const updateApplication = (
    key: keyof CitizenApplication,
    value: CitizenApplication[keyof CitizenApplication],
  ) => {
    setApplication((prev) => ({
      ...prev,
      [key]: value,
      ...(key === 'intent' ? { hasSelectedTokenIntent: true } : {}),
    }));
  };

  const handleNext = async () => {
    setSaveError(null);
    try {
      await saveCitizenWhy(application.why);
      await refetchUser();

      void logMetric({
        event: 'citizen-applied',
        category: 'citizenship',
        value: 'applied',
      });
    } catch (error) {
      setSaveError(error);
      return;
    }

    router.push('/citizenship/validation?intent=apply');
  };

  if (!isCitizenshipEnabled) {
    return <PageNotFound error="" />;
  }

  if (!user && !isLoading) {
    return <PageNotFound error="" />;
  }

  return (
    <>
      <Head>
        <title>{`${t('subscriptions_citizen_apply_title')} - ${t(
          'subscriptions_title',
        )} - ${PLATFORM_NAME}`}</title>
      </Head>

      <div className="w-full max-w-screen-sm mx-auto p-8">
        <Heading level={1} className="mb-4">
          {t('subscriptions_citizen_apply_title')}
        </Heading>
        <ProgressBar steps={SUBSCRIPTION_CITIZEN_STEPS} />

        <main className="pt-14 pb-24 flex flex-col gap-6">
          {!isMember && renderUserMessage()}

          {citizenshipStatus && (
            <div>
              {t.rich('subscriptions_citizen_buy_more', {
                link: (chunks) => (
                  <a
                    href="/token"
                    target="_blank"
                    rel="noopener noreferrer"
                    style={{ textDecoration: 'underline' }}
                  >
                    {chunks}
                  </a>
                ),
              })}
            </div>
          )}

          {!citizenshipStatus && (
            <>
              <CitizenWhy
                updateApplication={updateApplication}
                application={application}
              />
              <div className="py-4">
                {saveError ? <ErrorMessage error={saveError} /> : null}
                <Button
                  isEnabled={Boolean(application?.why)}
                  onClick={handleNext}
                >
                  {t('subscriptions_citizen_start_journey')}
                </Button>
                <p className="mt-4 text-center text-sm text-gray-500">
                  {t('subscriptions_citizen_hero_fineprint')}
                </p>
              </div>
            </>
          )}
        </main>
      </div>
    </>
  );
};

export default CitizenWhyPage;
