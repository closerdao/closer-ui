type EnvGate = () => string | undefined;

type FeatureEntry =
  | { envGate: EnvGate; configSlug: string }
  | { envGate: EnvGate; configSlug?: never }
  | { envGate?: never; configSlug: string };

// Env gates must stay literal `process.env.NEXT_PUBLIC_…` reads: Next only inlines those into the client bundle.
export const FEATURE_REGISTRY = {
  booking: {
    envGate: () => process.env.NEXT_PUBLIC_FEATURE_BOOKING,
    configSlug: 'booking',
  },
  subscriptions: {
    envGate: () => process.env.NEXT_PUBLIC_FEATURE_SUBSCRIPTIONS,
    configSlug: 'subscriptions',
  },
  volunteering: {
    envGate: () => process.env.NEXT_PUBLIC_FEATURE_VOLUNTEERING,
    configSlug: 'volunteering',
  },
  citizenship: {
    envGate: () => process.env.NEXT_PUBLIC_FEATURE_CITIZENSHIP,
    configSlug: 'citizenship',
  },
  learningHub: {
    envGate: () => process.env.NEXT_PUBLIC_FEATURE_COURSES,
    configSlug: 'learningHub',
  },
  blog: {
    envGate: () => process.env.NEXT_PUBLIC_FEATURE_BLOG,
    configSlug: 'blog',
  },
  roles: {
    envGate: () => process.env.NEXT_PUBLIC_FEATURE_ROLES,
    configSlug: 'roles',
  },
  affiliate: {
    envGate: () => process.env.NEXT_PUBLIC_FEATURE_AFFILIATE,
    configSlug: 'affiliate',
  },
  fundraiser: {
    envGate: () => process.env.NEXT_PUBLIC_FEATURE_SUPPORT_US,
    configSlug: 'fundraiser',
  },
  credits: {
    envGate: () => process.env.NEXT_PUBLIC_FEATURE_CARROTS,
    configSlug: 'credit',
  },
  referral: {
    envGate: () => process.env.NEXT_PUBLIC_FEATURE_REFERRAL,
    configSlug: 'referral',
  },
  tokenSale: { envGate: () => process.env.NEXT_PUBLIC_FEATURE_TOKEN_SALE },
  web3Wallet: { envGate: () => process.env.NEXT_PUBLIC_FEATURE_WEB3_WALLET },
  web3Booking: { envGate: () => process.env.NEXT_PUBLIC_FEATURE_WEB3_BOOKING },
  federation: { envGate: () => process.env.NEXT_PUBLIC_FEATURE_FEDERATION },
  signupSubscribe: {
    envGate: () => process.env.NEXT_PUBLIC_FEATURE_SIGNUP_SUBSCRIBE,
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

type EnvGatedFeature = {
  [K in Feature]: (typeof FEATURE_REGISTRY)[K] extends { envGate: EnvGate }
    ? K
    : never;
}[Feature];

// The build-time half alone, for call sites that do not (yet) check config.
export const isFeatureEnvEnabled = (feature: EnvGatedFeature): boolean =>
  FEATURE_REGISTRY[feature].envGate() === 'true';

export const isFeatureEnabled = (
  feature: Feature,
  config: object | null | undefined,
): boolean => {
  const entry: FeatureEntry = FEATURE_REGISTRY[feature];
  const envOn = !entry.envGate || entry.envGate() === 'true';
  const configOn =
    !entry.configSlug ||
    (config as Record<string, { enabled?: unknown } | undefined> | null)?.[
      entry.configSlug
    ]?.enabled === true;
  return envOn && configOn;
};
