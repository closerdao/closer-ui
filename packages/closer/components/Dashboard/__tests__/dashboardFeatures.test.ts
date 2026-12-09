import {
  getDashboardSubscriptionPlans,
  resolveDashboardFeatures,
} from '../dashboardFeatures';

describe('resolveDashboardFeatures', () => {
  const prev = { ...process.env };

  beforeEach(() => {
    process.env.NEXT_PUBLIC_FEATURE_BOOKING = 'true';
    process.env.NEXT_PUBLIC_FEATURE_SUPPORT_US = 'false';
  });

  afterEach(() => {
    process.env = { ...prev };
  });

  it('requires both the platform config and the env flag', () => {
    const config = { booking: { enabled: true } };

    expect(resolveDashboardFeatures(config).isBookingEnabled).toBe(true);
    process.env.NEXT_PUBLIC_FEATURE_BOOKING = 'false';
    expect(resolveDashboardFeatures(config).isBookingEnabled).toBe(false);
  });

  it('handles a null config without throwing', () => {
    expect(() => resolveDashboardFeatures(null)).not.toThrow();
    expect(resolveDashboardFeatures(null).isBookingEnabled).toBe(false);
  });

  it('does not env-gate the fundraiser', () => {
    expect(
      resolveDashboardFeatures({ fundraiser: { enabled: true } })
        .isFundraiserEnabled,
    ).toBe(true);
    expect(
      resolveDashboardFeatures({ fundraiser: { enabled: 'yes' } })
        .isFundraiserEnabled,
    ).toBe(false);
  });
});

describe('getDashboardSubscriptionPlans', () => {
  const config = {
    subscriptions: {
      enabled: true,
      elements: [
        { slug: 'free', title: 'Free', priceId: 'free', available: true },
        {
          slug: 'wanderer',
          title: 'Wanderer',
          priceId: 'price_1',
          available: true,
        },
        {
          slug: 'pioneer',
          title: 'Pioneer',
          priceId: 'price_2',
          available: false,
        },
        {
          slug: 'citizen',
          title: 'Citizen',
          priceId: 'price_3',
          available: true,
        },
      ],
    },
  };

  it('returns paid plans in config order, excluding free and citizen', () => {
    expect(getDashboardSubscriptionPlans(config)).toEqual([
      { slug: 'wanderer', title: 'Wanderer' },
      { slug: 'pioneer', title: 'Pioneer' },
    ]);
  });

  it('includes plans that are not currently on sale', () => {
    // Existing subscribers still need counting after a plan is retired.
    expect(
      getDashboardSubscriptionPlans(config).map((plan) => plan.slug),
    ).toContain('pioneer');
  });

  it('returns an empty list when subscriptions are unconfigured', () => {
    expect(getDashboardSubscriptionPlans({})).toEqual([]);
    expect(getDashboardSubscriptionPlans(null)).toEqual([]);
  });
});
