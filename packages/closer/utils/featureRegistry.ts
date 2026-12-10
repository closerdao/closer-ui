type EnvGate = () => string | undefined;

type FeatureEntry =
  | { envGate: EnvGate; envVar: string; configSlug: string }
  | { envGate: EnvGate; envVar: string; configSlug?: never }
  | { envGate?: never; envVar?: never; configSlug: string };

// Env gates must stay literal `process.env.NEXT_PUBLIC_…` reads: Next only inlines those into the client bundle.
export const FEATURE_REGISTRY = {
  booking: {
    envGate: () => process.env.NEXT_PUBLIC_FEATURE_BOOKING,
    envVar: 'NEXT_PUBLIC_FEATURE_BOOKING',
    configSlug: 'booking',
  },
  subscriptions: {
    envGate: () => process.env.NEXT_PUBLIC_FEATURE_SUBSCRIPTIONS,
    envVar: 'NEXT_PUBLIC_FEATURE_SUBSCRIPTIONS',
    configSlug: 'subscriptions',
  },
  volunteering: {
    envGate: () => process.env.NEXT_PUBLIC_FEATURE_VOLUNTEERING,
    envVar: 'NEXT_PUBLIC_FEATURE_VOLUNTEERING',
    configSlug: 'volunteering',
  },
  citizenship: {
    envGate: () => process.env.NEXT_PUBLIC_FEATURE_CITIZENSHIP,
    envVar: 'NEXT_PUBLIC_FEATURE_CITIZENSHIP',
    configSlug: 'citizenship',
  },
  learningHub: {
    envGate: () => process.env.NEXT_PUBLIC_FEATURE_COURSES,
    envVar: 'NEXT_PUBLIC_FEATURE_COURSES',
    configSlug: 'learningHub',
  },
  blog: {
    envGate: () => process.env.NEXT_PUBLIC_FEATURE_BLOG,
    envVar: 'NEXT_PUBLIC_FEATURE_BLOG',
    configSlug: 'blog',
  },
  roles: {
    envGate: () => process.env.NEXT_PUBLIC_FEATURE_ROLES,
    envVar: 'NEXT_PUBLIC_FEATURE_ROLES',
    configSlug: 'roles',
  },
  affiliate: {
    envGate: () => process.env.NEXT_PUBLIC_FEATURE_AFFILIATE,
    envVar: 'NEXT_PUBLIC_FEATURE_AFFILIATE',
    configSlug: 'affiliate',
  },
  fundraiser: {
    envGate: () => process.env.NEXT_PUBLIC_FEATURE_SUPPORT_US,
    envVar: 'NEXT_PUBLIC_FEATURE_SUPPORT_US',
    configSlug: 'fundraiser',
  },
  credits: {
    envGate: () => process.env.NEXT_PUBLIC_FEATURE_CARROTS,
    envVar: 'NEXT_PUBLIC_FEATURE_CARROTS',
    configSlug: 'credit',
  },
  referral: {
    envGate: () => process.env.NEXT_PUBLIC_FEATURE_REFERRAL,
    envVar: 'NEXT_PUBLIC_FEATURE_REFERRAL',
    configSlug: 'referral',
  },
  tokenSale: {
    envGate: () => process.env.NEXT_PUBLIC_FEATURE_TOKEN_SALE,
    envVar: 'NEXT_PUBLIC_FEATURE_TOKEN_SALE',
  },
  web3Wallet: {
    envGate: () => process.env.NEXT_PUBLIC_FEATURE_WEB3_WALLET,
    envVar: 'NEXT_PUBLIC_FEATURE_WEB3_WALLET',
  },
  web3Booking: {
    envGate: () => process.env.NEXT_PUBLIC_FEATURE_WEB3_BOOKING,
    envVar: 'NEXT_PUBLIC_FEATURE_WEB3_BOOKING',
  },
  federation: {
    envGate: () => process.env.NEXT_PUBLIC_FEATURE_FEDERATION,
    envVar: 'NEXT_PUBLIC_FEATURE_FEDERATION',
  },
  signupSubscribe: {
    envGate: () => process.env.NEXT_PUBLIC_FEATURE_SIGNUP_SUBSCRIBE,
    envVar: 'NEXT_PUBLIC_FEATURE_SIGNUP_SUBSCRIBE',
  },
  residency: {
    envGate: () => process.env.NEXT_PUBLIC_FEATURE_RESIDENCY,
    envVar: 'NEXT_PUBLIC_FEATURE_RESIDENCY',
  },
  localeSwitch: {
    envGate: () => process.env.NEXT_PUBLIC_FEATURE_LOCALE_SWITCH,
    envVar: 'NEXT_PUBLIC_FEATURE_LOCALE_SWITCH',
  },
  events: { configSlug: 'events' },
  community: { configSlug: 'community' },
  governance: { configSlug: 'governance' },
  cohousing: { configSlug: 'cohousing' },
  engagement: { configSlug: 'engagement' },
  applications: { configSlug: 'applications' },
  webinar: { configSlug: 'webinar' },
  payment: { configSlug: 'payment' },
} satisfies Record<string, FeatureEntry>;

export type Feature = keyof typeof FEATURE_REGISTRY;

type Entry<K extends Feature> = (typeof FEATURE_REGISTRY)[K];

export type EnvGatedFeature = {
  [K in Feature]: Entry<K> extends { envGate: EnvGate } ? K : never;
}[Feature];

export type EnvOnlyFeature = {
  [K in Feature]: Entry<K> extends { configSlug: string }
    ? never
    : Entry<K> extends { envGate: EnvGate }
      ? K
      : never;
}[Feature];

const isEnvOn = (entry: FeatureEntry): boolean =>
  !entry.envGate || entry.envGate() === 'true';

// Only for features with no config switch; a two-switch feature goes through isFeatureEnabled.
export const isFeatureEnvEnabled = (feature: EnvOnlyFeature): boolean =>
  FEATURE_REGISTRY[feature].envGate() === 'true';

// Admin config screens only: there the config switch is the thing being edited, so only the build can lock it.
export const isFeatureUnlockedByEnv = (feature: Feature): boolean =>
  isEnvOn(FEATURE_REGISTRY[feature]);

export const getFeatureEnvVar = (feature: EnvGatedFeature): string =>
  FEATURE_REGISTRY[feature].envVar;

export const isFeatureEnabled = (
  feature: Feature,
  config: object | null | undefined,
): boolean => {
  const entry: FeatureEntry = FEATURE_REGISTRY[feature];
  const configOn =
    !entry.configSlug ||
    (config as Record<string, { enabled?: unknown } | undefined> | null)?.[
      entry.configSlug
    ]?.enabled === true;
  return isEnvOn(entry) && configOn;
};
