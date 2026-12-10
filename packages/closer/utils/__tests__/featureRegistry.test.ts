import {
  EnvGatedFeature,
  EnvOnlyFeature,
  FEATURE_REGISTRY,
  Feature,
  getFeatureEnvVar,
  isFeatureEnabled,
  isFeatureEnvEnabled,
  isFeatureUnlockedByEnv,
} from '../featureRegistry';

const ENV_GATE_BY_FEATURE: Record<Feature, string | null> = {
  booking: 'NEXT_PUBLIC_FEATURE_BOOKING',
  subscriptions: 'NEXT_PUBLIC_FEATURE_SUBSCRIPTIONS',
  volunteering: 'NEXT_PUBLIC_FEATURE_VOLUNTEERING',
  citizenship: 'NEXT_PUBLIC_FEATURE_CITIZENSHIP',
  learningHub: 'NEXT_PUBLIC_FEATURE_COURSES',
  blog: 'NEXT_PUBLIC_FEATURE_BLOG',
  roles: 'NEXT_PUBLIC_FEATURE_ROLES',
  affiliate: 'NEXT_PUBLIC_FEATURE_AFFILIATE',
  fundraiser: 'NEXT_PUBLIC_FEATURE_SUPPORT_US',
  credits: 'NEXT_PUBLIC_FEATURE_CARROTS',
  referral: 'NEXT_PUBLIC_FEATURE_REFERRAL',
  tokenSale: 'NEXT_PUBLIC_FEATURE_TOKEN_SALE',
  web3Wallet: 'NEXT_PUBLIC_FEATURE_WEB3_WALLET',
  web3Booking: 'NEXT_PUBLIC_FEATURE_WEB3_BOOKING',
  federation: 'NEXT_PUBLIC_FEATURE_FEDERATION',
  signupSubscribe: 'NEXT_PUBLIC_FEATURE_SIGNUP_SUBSCRIBE',
  residency: 'NEXT_PUBLIC_FEATURE_RESIDENCY',
  localeSwitch: 'NEXT_PUBLIC_FEATURE_LOCALE_SWITCH',
  events: null,
  community: null,
  governance: null,
  cohousing: null,
  engagement: null,
  applications: null,
  webinar: null,
  payment: null,
};

const CONFIG_SLUG_BY_FEATURE: Record<Feature, string | null> = {
  booking: 'booking',
  subscriptions: 'subscriptions',
  volunteering: 'volunteering',
  citizenship: 'citizenship',
  learningHub: 'learningHub',
  blog: 'blog',
  roles: 'roles',
  affiliate: 'affiliate',
  fundraiser: 'fundraiser',
  credits: 'credit',
  referral: 'referral',
  tokenSale: null,
  web3Wallet: null,
  web3Booking: null,
  federation: null,
  signupSubscribe: null,
  residency: null,
  localeSwitch: null,
  events: 'events',
  community: 'community',
  governance: 'governance',
  cohousing: 'cohousing',
  engagement: 'engagement',
  applications: 'applications',
  webinar: 'webinar',
  payment: 'payment',
};

const ENV_STATES = ['on', 'off', 'unset'] as const;
const CONFIG_STATES = ['true', 'false', 'missing'] as const;

const cases = (Object.keys(FEATURE_REGISTRY) as Feature[]).flatMap((feature) =>
  ENV_STATES.flatMap((env) =>
    CONFIG_STATES.map((cfg) => {
      const envGate = ENV_GATE_BY_FEATURE[feature];
      const slug = CONFIG_SLUG_BY_FEATURE[feature];
      const expected =
        (envGate === null || env === 'on') && (slug === null || cfg === 'true');
      return { feature, env, cfg, envGate, slug, expected };
    }),
  ),
);

describe('FEATURE_REGISTRY', () => {
  const prev = { ...process.env };

  afterEach(() => {
    process.env = { ...prev };
  });

  it('has a pinned row for every feature', () => {
    expect(Object.keys(ENV_GATE_BY_FEATURE).sort()).toEqual(
      Object.keys(FEATURE_REGISTRY).sort(),
    );
    expect(Object.keys(CONFIG_SLUG_BY_FEATURE).sort()).toEqual(
      Object.keys(FEATURE_REGISTRY).sort(),
    );
  });

  it.each(cases)(
    '$feature: env $env, config enabled $cfg -> $expected',
    ({ feature, env, cfg, envGate, slug, expected }) => {
      for (const name of Object.values(ENV_GATE_BY_FEATURE)) {
        if (name) delete process.env[name];
      }
      if (envGate && env !== 'unset') {
        process.env[envGate] = env === 'on' ? 'true' : 'false';
      }
      const config =
        slug && cfg !== 'missing'
          ? { [slug]: { enabled: cfg === 'true' } }
          : {};

      expect(isFeatureEnabled(feature, config)).toBe(expected);
    },
  );

  it('treats a missing config object as disabled', () => {
    expect(isFeatureEnabled('events', null)).toBe(false);
    expect(isFeatureEnabled('events', undefined)).toBe(false);
  });

  it('only accepts a literal true from config', () => {
    expect(isFeatureEnabled('events', { events: { enabled: 'yes' } })).toBe(
      false,
    );
  });

  it('names the env var each env gate reads', () => {
    for (const [feature, envGate] of Object.entries(ENV_GATE_BY_FEATURE)) {
      if (!envGate) continue;
      expect(getFeatureEnvVar(feature as EnvGatedFeature)).toBe(envGate);
    }
  });

  const envOnlyCases = (
    Object.entries(ENV_GATE_BY_FEATURE).filter(
      ([feature, envGate]) =>
        envGate !== null && CONFIG_SLUG_BY_FEATURE[feature as Feature] === null,
    ) as [EnvOnlyFeature, string][]
  ).flatMap(([feature, envGate]) =>
    (['true', 'false', 'yes', undefined] as const).map((value) => ({
      feature,
      envGate,
      value,
      expected: value === 'true',
    })),
  );

  it.each(envOnlyCases)(
    'isFeatureEnvEnabled($feature) with env $value -> $expected',
    ({ feature, envGate, value, expected }) => {
      if (value === undefined) delete process.env[envGate];
      else process.env[envGate] = value;

      expect(isFeatureEnvEnabled(feature)).toBe(expected);
    },
  );

  it('refuses a two-switch feature at the type level', () => {
    process.env.NEXT_PUBLIC_FEATURE_BOOKING = 'true';
    // @ts-expect-error booking has a config switch too; use isFeatureEnabled.
    isFeatureEnvEnabled('booking');
    // @ts-expect-error events has no env switch at all.
    expect(() => isFeatureEnvEnabled('events')).toThrow();
  });

  it('isFeatureUnlockedByEnv reads only the env half', () => {
    process.env.NEXT_PUBLIC_FEATURE_BOOKING = 'true';
    expect(isFeatureUnlockedByEnv('booking')).toBe(true);
    process.env.NEXT_PUBLIC_FEATURE_BOOKING = 'false';
    expect(isFeatureUnlockedByEnv('booking')).toBe(false);
    expect(isFeatureUnlockedByEnv('events')).toBe(true);
  });
});
