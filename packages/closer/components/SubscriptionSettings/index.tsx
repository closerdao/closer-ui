import Link from 'next/link';

import { useMemo, useState } from 'react';

import { useTranslations } from 'next-intl';

import { useAuth } from '../../contexts/auth';
import { useActiveSubscription } from '../../hooks/useActiveSubscription';
import { SubscriptionsConfig } from '../../types/subscriptions';
import { getCachedConfig } from '../../utils/cachedConfig.helpers';
import { parseMessageFromError } from '../../utils/common';
import { getPaidSubscriptionPlans } from '../../utils/subscriptions.helpers';
import SubscriptionManageCard from '../SubscriptionManageCard';
import { Button, ErrorMessage, LinkButton } from '../ui';

/**
 * Managing an existing membership: change plan, cancel, resume. Lives in the
 * settings tabs rather than on /subscriptions, where a membership card above
 * the plan comparison table read as two competing offers.
 */
const SubscriptionSettings = () => {
  const t = useTranslations();
  const { user } = useAuth();
  const [portalError, setPortalError] = useState<string | null>(null);
  const [isOpeningPortal, setIsOpeningPortal] = useState(false);

  const subscriptionsConfig = getCachedConfig(
    'subscriptions',
  ) as SubscriptionsConfig | null;
  const paymentConfig = getCachedConfig('payment') as {
    fiatCur?: string;
    utilityFiatCur?: string;
  } | null;

  const currency =
    paymentConfig?.fiatCur || paymentConfig?.utilityFiatCur || 'EUR';

  const plans = useMemo(
    () => getPaidSubscriptionPlans(subscriptionsConfig),
    [subscriptionsConfig],
  );

  const {
    userActivePlan,
    hasActiveSubscription,
    isOnDeprecatedPlan,
    isOnLegacyPricing,
    isCancelled,
    validUntil,
    actionState,
    clearActionError,
    changePlan,
    cancel,
    resume,
    openCustomerPortal,
  } = useActiveSubscription(plans);

  const otherPlans = useMemo(
    () => plans.filter((plan) => plan.priceId !== userActivePlan?.priceId),
    [plans, userActivePlan],
  );

  // validUntil is not extended during a retry, so this ignores hasActiveSubscription.
  const isPaymentRetrying =
    user?.subscription?.status === 'past_due' ||
    user?.subscription?.status === 'unpaid';

  const updateCard = async () => {
    setPortalError(null);
    setIsOpeningPortal(true);
    try {
      await openCustomerPortal();
    } catch (error: unknown) {
      setPortalError(parseMessageFromError(error));
    } finally {
      setIsOpeningPortal(false);
    }
  };

  const paymentRetryNotice = isPaymentRetrying ? (
    <div
      role="status"
      className="rounded-xl border border-line bg-accent-light p-4 flex flex-col gap-3"
    >
      <p className="font-semibold">
        {t('subscriptions_settings_payment_retry_title')}
      </p>
      <p className="text-sm">
        {t('subscriptions_settings_payment_retry_body')}
      </p>
      {portalError ? <ErrorMessage error={portalError} /> : null}
      <Button
        size="small"
        isFullWidth={false}
        isLoading={isOpeningPortal}
        onClick={updateCard}
      >
        {t('subscriptions_settings_update_card_button')}
      </Button>
    </div>
  ) : null;

  if (!hasActiveSubscription && isPaymentRetrying) {
    return paymentRetryNotice;
  }

  if (!hasActiveSubscription) {
    return (
      <div className="flex flex-col gap-4">
        <p>{t('subscriptions_settings_no_membership')}</p>
        <LinkButton href="/subscriptions" isFullWidth={false} size="small">
          {t('subscriptions_settings_view_plans_button')}
        </LinkButton>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      {paymentRetryNotice}
      <SubscriptionManageCard
        activePlan={userActivePlan}
        planTitleFallback={user?.subscription?.plan}
        price={user?.subscription?.monthlyPrice?.val}
        currency={currency}
        validUntil={validUntil}
        isCancelled={isCancelled}
        isOnDeprecatedPlan={isOnDeprecatedPlan}
        isOnLegacyPricing={isOnLegacyPricing}
        isBusy={actionState.isBusy}
        error={actionState.error}
        otherPlans={otherPlans}
        onChangePlan={changePlan}
        onCancel={cancel}
        onResume={resume}
        onDismissError={clearActionError}
      />
      <Link href="/subscriptions" className="text-sm underline w-fit">
        {t('subscriptions_compare_title')}
      </Link>
    </div>
  );
};

export default SubscriptionSettings;
