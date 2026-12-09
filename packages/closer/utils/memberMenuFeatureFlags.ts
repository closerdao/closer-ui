import { getReserveTokenDisplay } from './config.utils';
import { Feature, isFeatureEnabled } from './featureRegistry';

const MEMBER_MENU_FEATURES = {
  isBookingEnabled: 'booking',
  areSubscriptionsEnabled: 'subscriptions',
  isVolunteeringEnabled: 'volunteering',
  isEventsEnabled: 'events',
  isCommunityEnabled: 'community',
  isGovernanceEnabled: 'governance',
  isLearningHubEnabled: 'learningHub',
  isBlogEnabled: 'blog',
  isCitizenshipEnabled: 'citizenship',
  isRolesEnabled: 'roles',
  isAffiliateEnabled: 'affiliate',
  isCohousingEnabled: 'cohousing',
  isEngagementEnabled: 'engagement',
  isApplicationsEnabled: 'applications',
} as const satisfies Record<string, Feature>;

type MemberMenuFeatureKey = keyof typeof MEMBER_MENU_FEATURES;

export type MemberMenuFeatureFlags = Record<MemberMenuFeatureKey, boolean> & {
  ready: boolean;
  appName: string | undefined;
  reserveToken: string;
  isFaqEnabled: boolean;
};

const resolveMenuFeatures = (
  config: Record<string, any> | null,
): Record<MemberMenuFeatureKey, boolean> =>
  Object.fromEntries(
    Object.entries(MEMBER_MENU_FEATURES).map(([key, feature]) => [
      key,
      config !== null && isFeatureEnabled(feature, config),
    ]),
  ) as Record<MemberMenuFeatureKey, boolean>;

export function deriveMemberMenuFeatureFlags(
  config: Record<string, any> | null | undefined,
): MemberMenuFeatureFlags {
  if (!config?._configLoaded) {
    return {
      ready: false,
      appName: config?.APP_NAME,
      reserveToken: getReserveTokenDisplay(config ?? {}),
      isFaqEnabled: false,
      ...resolveMenuFeatures(null),
    };
  }

  return {
    ready: true,
    appName: config.APP_NAME,
    reserveToken: getReserveTokenDisplay(config),
    isFaqEnabled: Boolean(config.FAQS_GOOGLE_SHEET_ID),
    ...resolveMenuFeatures(config),
  };
}
