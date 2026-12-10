import {
  EnvGatedFeature,
  getFeatureEnvVar,
  isFeatureUnlockedByEnv,
} from '../utils/featureRegistry';

// Admin screens edit the config switch, so they only ask whether the build's env switch locks a group.

/**
 * Config groups edited on a dedicated screen rather than the generic admin
 * form, and therefore hidden from the generic list.
 */
export const HIDDEN_CONFIGS = ['theming'];

/** Shipped, but still rough enough to warrant a warning next to the toggle. */
export const BETA_FEATURES = ['community', 'governance'];

/** Env switches that unlock each config group (any one will do); unlisted groups have none. */
const ENV_FEATURES_BY_CONFIG: Record<string, readonly EnvGatedFeature[]> = {
  booking: ['booking'],
  'booking-rules': ['booking'],
  payment: ['booking'],
  volunteering: ['volunteering'],
  subscriptions: ['subscriptions'],
  fundraiser: ['fundraiser'],
  learningHub: ['learningHub'],
  courses: ['learningHub'],
  citizenship: ['citizenship'],
  affiliate: ['affiliate'],
  blog: ['blog'],
  roles: ['roles'],
  residency: ['residency'],
  referral: ['referral'],
  credit: ['credits'],
  airdrop: ['web3Wallet'],
  governance: ['web3Wallet'],
  // `token` also carries the financed-purchase terms, which matter to token bookings too.
  token: ['web3Wallet', 'web3Booking'],
};

/** The env var to set to unlock each env-gated config group. */
export const FEATURE_FLAG_BY_CONFIG: Record<string, string> =
  Object.fromEntries(
    Object.entries(ENV_FEATURES_BY_CONFIG).map(([slug, features]) => [
      slug,
      getFeatureEnvVar(features[0]),
    ]),
  );

/** Config groups that are always available, whatever the environment says. */
const ALWAYS_ALLOWED_CONFIGS = [
  'general',
  'events',
  'applications',
  'cohousing',
  'engagement',
  'localization',
  'newsletter',
  'photo-gallery',
  'accounting-entities',
  'community',
  'webinar',
  'quests',
];

/** Whether the build's env switch lets an admin turn this group on. */
export const isConfigUnlockedByEnv = (slug: string): boolean => {
  const features = ENV_FEATURES_BY_CONFIG[slug];
  return !features || features.some(isFeatureUnlockedByEnv);
};

/** Config groups this build lets an admin edit; read per call so tests can flip env. */
export const getEffectiveAllowedConfigs = (): string[] => [
  ...ALWAYS_ALLOWED_CONFIGS,
  ...Object.keys(ENV_FEATURES_BY_CONFIG).filter(isConfigUnlockedByEnv),
];
