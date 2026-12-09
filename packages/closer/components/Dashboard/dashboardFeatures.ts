import { isFeatureEnabled } from '../../utils/featureRegistry';
import { getPaidSubscriptionPlans } from '../../utils/subscriptions.helpers';

export interface DashboardFeatures {
  isBookingEnabled: boolean;
  isSubscriptionsEnabled: boolean;
  isEventsEnabled: boolean;
  isVolunteeringEnabled: boolean;
  isCitizenshipEnabled: boolean;
  isTokenSaleEnabled: boolean;
  isWeb3Enabled: boolean;
  isAffiliateEnabled: boolean;
  isGovernanceEnabled: boolean;
  isApplicationsEnabled: boolean;
  isFundraiserEnabled: boolean;
  isLearningHubEnabled: boolean;
  isPaymentEnabled: boolean;
}

export const resolveDashboardFeatures = (config: any): DashboardFeatures => ({
  isBookingEnabled: isFeatureEnabled('booking', config),
  isSubscriptionsEnabled: isFeatureEnabled('subscriptions', config),
  isVolunteeringEnabled: isFeatureEnabled('volunteering', config),
  isCitizenshipEnabled: isFeatureEnabled('citizenship', config),
  isAffiliateEnabled: isFeatureEnabled('affiliate', config),
  isLearningHubEnabled: isFeatureEnabled('learningHub', config),
  isTokenSaleEnabled: isFeatureEnabled('tokenSale', config),
  isWeb3Enabled: isFeatureEnabled('web3Wallet', config),
  isEventsEnabled: isFeatureEnabled('events', config),
  isGovernanceEnabled: isFeatureEnabled('governance', config),
  isApplicationsEnabled: isFeatureEnabled('applications', config),
  // Unlike the registry's fundraiser, the dashboard has never env-gated it.
  isFundraiserEnabled: config?.fundraiser?.enabled === true,
  isPaymentEnabled: isFeatureEnabled('payment', config),
});

/**
 * Paid subscription plans, in config order. The subscriptions donut used to
 * hardcode TDF's `wanderer` / `pioneer`, which renders empty tiers on every
 * other app.
 */
export const getDashboardSubscriptionPlans = (
  config: any,
): { slug: string; title: string }[] =>
  getPaidSubscriptionPlans(config?.subscriptions, { availableOnly: false })
    .filter((plan) => typeof plan?.slug === 'string' && plan.slug.length > 0)
    .map((plan) => ({ slug: plan.slug, title: plan.title || plan.slug }));
