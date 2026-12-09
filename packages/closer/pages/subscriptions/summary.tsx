import Head from 'next/head';
import { useRouter } from 'next/router';

import { useEffect, useRef, useState } from 'react';

import Counter from '../../components/Counter';
import {
  BackButton,
  Button,
  Heading,
  ProgressBar,
  Row,
} from '../../components/ui/';

import { NextPage } from 'next';
import { useTranslations } from 'next-intl';

import {
  DEFAULT_CURRENCY,
  MAX_CREDITS_PER_MONTH,
  SUBSCRIPTION_STEPS,
} from '../../constants';
import { useAuth } from '../../contexts/auth';
import { useConfig } from '../../hooks/useConfig';
import { useIntroOfferEligibility } from '../../hooks/useIntroOfferEligibility';
import { GeneralConfig, PaymentConfig } from '../../types';
import {
  SelectedPlan,
  SubscriptionPlan,
  // Tier,
  SubscriptionsConfig,
} from '../../types/subscriptions';
import { isFeatureEnvEnabled } from '../../utils/featureRegistry';
import {
  calculateSubscriptionPrice,
  getVatInfo,
  priceFormat,
} from '../../utils/helpers';
import { logMetric } from '../../utils/metrics';
import { formatPageTitle, resolvePlatformName } from '../../utils/platformName';
import {
  getPaidSubscriptionPlans,
  getSubscriptionSuccessUrl,
  isFirstMonthFreePlan,
  isSubscriptionActive,
} from '../../utils/subscriptions.helpers';
import PageNotFound from '../not-found';

interface Props {
  subscriptionsConfig: SubscriptionsConfig;
  generalConfig: GeneralConfig | null;
  error?: string;
  paymentConfig: PaymentConfig | null;
}

const SubscriptionsSummaryPage: NextPage<Props> = ({
  subscriptionsConfig,
  generalConfig,
  error,
  paymentConfig,
}) => {
  const t = useTranslations();
  const { isAuthenticated, isLoading, user } = useAuth();
  const { eligibleForIntro } = useIntroOfferEligibility();
  const router = useRouter();
  const defaultConfig = useConfig();
  const { priceId, monthlyCredits } = router.query;
  const defaultVatRate = Number(process.env.NEXT_PUBLIC_VAT_RATE) || 0;
  const vatRateFromConfig = Number(paymentConfig?.vatRate);
  const vatRate = vatRateFromConfig || defaultVatRate;

  const areSubscriptionsEnabled =
    subscriptionsConfig?.enabled && isFeatureEnvEnabled('subscriptions');

  const PLATFORM_NAME = resolvePlatformName(generalConfig, defaultConfig);

  const subscriptionPlans = getPaidSubscriptionPlans(subscriptionsConfig, {
    availableOnly: false,
  });

  const [selectedSubscription, setSelectedSubscription] =
    useState<SubscriptionPlan>();

  const [selectedPlan, setSelectedPlan] = useState<SelectedPlan>();

  const defaultMonthlyCredits = Math.min(
    parseFloat(monthlyCredits as string) || selectedPlan?.monthlyCredits || 0,
    MAX_CREDITS_PER_MONTH,
  );
  const [monthlyCreditsSelected, setMonthlyCreditsSelected] = useState<number>(
    defaultMonthlyCredits,
  );

  const hasComponentRendered = useRef(false);

  useEffect(() => {
    if (!hasComponentRendered.current && selectedPlan) {
      // The plan goes in `value`, not the event name: the tiers this used to
      // split on were TDF's plan titles, so every other platform logged all of
      // its traffic as tier 2.
      void logMetric({
        event: 'subscription-plan-view',
        category: 'subscriptions',
        value: selectedPlan.slug,
      });
      hasComponentRendered.current = true;
    }
  }, [selectedPlan]);

  useEffect(() => {
    if (isSubscriptionActive(user?.subscription)) {
      router.push('/subscriptions');
    }
  }, []);

  useEffect(() => {
    if (priceId && subscriptionPlans) {
      const selectedSubscriptionPlan = subscriptionPlans.find(
        (plan: SubscriptionPlan) => plan.priceId.includes(priceId as string),
      );

      setSelectedSubscription(selectedSubscriptionPlan);
      setMonthlyCreditsSelected(
        selectedSubscriptionPlan?.monthlyCredits ? 1 : 0,
      );

      setSelectedPlan({
        slug: selectedSubscriptionPlan?.slug,
        title: selectedSubscriptionPlan?.title as string,
        monthlyCredits: selectedSubscriptionPlan?.monthlyCredits ? 1 : 0,
        price: selectedSubscriptionPlan?.price as number,
        tiersAvailable: selectedSubscriptionPlan?.tiersAvailable as boolean,
      });
    }
  }, [priceId, monthlyCredits]);

  useEffect(() => {
    if (!isLoading) {
      if (!isAuthenticated) {
        router.push(`/signup?back=${router.asPath}`);
      }
    }
  }, [isAuthenticated, isLoading]);

  const goBack = () => {
    router.push('/subscriptions');
  };

  const handleEditPlan = () => {
    router.push('/subscriptions');
  };

  const handleCheckout = () => {
    if (selectedPlan?.price === 0) {
      router.push(
        getSubscriptionSuccessUrl(subscriptionsConfig?.successPage, {
          priceId: Array.isArray(priceId) ? priceId[0] : priceId,
        }),
      );
    } else {
      router.push(
        `/subscriptions/checkout?priceId=${priceId}&monthlyCredits=${monthlyCreditsSelected}`,
      );
    }
  };

  if (!areSubscriptionsEnabled) {
    return <PageNotFound error="" />;
  }

  const total = calculateSubscriptionPrice(
    selectedPlan,
    monthlyCreditsSelected,
  );
  const firstMonthFree =
    isFirstMonthFreePlan(selectedSubscription) && eligibleForIntro;
  const dueToday = firstMonthFree ? 0 : total;

  return (
    <>
      <Head>
        <title>
          {formatPageTitle(
            t('subscriptions_summary_title'),
            t('subscriptions_title'),
            PLATFORM_NAME,
          )}
        </title>
      </Head>

      <div className="w-full max-w-screen-sm mx-auto p-8">
        <BackButton handleClick={goBack}>{t('buttons_back')}</BackButton>

        <Heading level={1} className="mb-4">
          <span className="mr-2">📑</span>
          <span>{t('subscriptions_summary_title')}</span>
        </Heading>

        <ProgressBar steps={SUBSCRIPTION_STEPS} />

        <main className="pt-14 pb-24 md:flex-row flex-wrap">
          <div className="mb-14">
            <Heading level={2} className="border-b pb-2 mb-6 text-xl">
              ♻️ {t('subscriptions_summary_your_subscription_subtitle')}
            </Heading>
            <div className="mb-10">
              <Row
                rowKey={t('subscriptions_summary_tier')}
                value={selectedPlan?.title}
              />
              {selectedPlan?.tiersAvailable && (
                <div className="flex space-between items-center mt-9">
                  <p className="flex-1">
                    {t('subscriptions_summary_stays_per_month')}
                  </p>
                  <Counter
                    value={monthlyCreditsSelected}
                    setFn={(value) => {
                      setMonthlyCreditsSelected(value);
                    }}
                    minValue={1}
                    maxValue={90}
                  />
                </div>
              )}
            </div>
            <Button
              className="mt-3"
              variant="secondary"
              onClick={handleEditPlan}
            >
              {t('subscriptions_summary_edit_button')}
            </Button>
          </div>

          <div className="mb-14">
            <Heading level={2} className="border-b pb-2 mb-6 text-xl">
              💰 {t('subscriptions_summary_costs_subtitle')}
            </Heading>
            <div className="mb-10">
              <Row
                rowKey={t('subscriptions_summary_subscription')}
                value={`${priceFormat(dueToday, DEFAULT_CURRENCY)}`}
                additionalInfo={
                  firstMonthFree
                    ? t('subscriptions_recurring_after_first_month', {
                        amount: priceFormat(total, DEFAULT_CURRENCY),
                      })
                    : `${t(
                        'bookings_checkout_step_total_description',
                      )} ${getVatInfo(
                        {
                          val: total,
                          cur: DEFAULT_CURRENCY,
                        },
                        vatRate,
                      )} ${t('subscriptions_summary_per_month')}`
                }
              />
            </div>
            <Button className="mt-3" onClick={handleCheckout}>
              {t('subscriptions_summary_checkout_button')}
            </Button>
          </div>
        </main>
      </div>
    </>
  );
};

export default SubscriptionsSummaryPage;
