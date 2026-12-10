import {
  EnvGatedFeature,
  getFeatureEnvVar,
  isFeatureUnlockedByEnv,
} from '../utils/featureRegistry';

/**
 * Which config groups an app is allowed to surface, and what unlocks each one.
 *
 * A feature in Closer is gated twice, and both gates have to pass:
 *
 *  1. A build-time `NEXT_PUBLIC_FEATURE_*` env var. Next.js inlines these at
 *     `next build`, so nothing in the running app can change one — the only fix
 *     is a new env value and a redeploy.
 *  2. The live `config.<slug>.enabled` flag, editable from the admin screens.
 *
 * The admin screens edit the second gate, so they ask only whether the first
 * one locks a group. Both gates live in `utils/featureRegistry.ts`; this module
 * maps config groups onto its features. It started out private to
 * `pages/admin/config.tsx`; `/first-steps` has to tell a new admin the same
 * story about the same features, so it lives here.
 */

/**
 * Config groups edited on a dedicated screen rather than the generic admin
 * form, and therefore hidden from the generic list.
 */
export const HIDDEN_CONFIGS = ['theming'];

/** Shipped, but still rough enough to warrant a warning next to the toggle. */
export const BETA_FEATURES = ['community', 'governance'];

/**
 * The registry features whose env switch unlocks each env-gated config group;
 * any one of them unlocks it. A group missing from this map is not env-gated
 * and is governed solely by its live `enabled` flag.
 */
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

/**
 * Whether the build-time half of a group's gate is satisfied. A group with no
 * env flag is always unlocked at this level.
 */
export const isConfigUnlockedByEnv = (slug: string): boolean => {
  const features = ENV_FEATURES_BY_CONFIG[slug];
  return !features || features.some(isFeatureUnlockedByEnv);
};

/**
 * The config groups this build is allowed to show at all. Read at call time:
 * the test suite sets `process.env.NEXT_PUBLIC_FEATURE_*` per case.
 */
export const getEffectiveAllowedConfigs = (): string[] => [
  ...ALWAYS_ALLOWED_CONFIGS,
  ...Object.keys(ENV_FEATURES_BY_CONFIG).filter(isConfigUnlockedByEnv),
];
