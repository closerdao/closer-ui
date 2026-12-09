import { getRedirectUrl, getSignupRedirectUrl } from '../auth.helpers';

const base = {
  back: undefined,
  source: undefined,
  start: undefined,
  end: undefined,
  adults: undefined,
  useTokens: undefined,
  eventId: undefined,
  volunteerId: undefined,
  hasSubscription: false,
};

describe('getRedirectUrl', () => {
  it('follows an on-site back path', () => {
    expect(getRedirectUrl({ ...base, back: '/events/abc?x=1' })).toBe(
      '/events/abc?x=1',
    );
  });

  it.each([
    'https://elsewhere.example',
    '//elsewhere.example',
    '/\\elsewhere.example',
    'javascript:alert(1)',
    '/\t/elsewhere.example',
  ])('falls back to / for back=%s', (back) => {
    expect(getRedirectUrl({ ...base, back })).toBe('/');
  });

  it('falls back to / for an off-site source', () => {
    expect(
      getRedirectUrl({
        ...base,
        source: '//elsewhere.example',
        hasSubscription: true,
      }),
    ).toBe('/');
  });

  it('follows an on-site source for subscribers', () => {
    expect(
      getRedirectUrl({ ...base, source: '/learn/a', hasSubscription: true }),
    ).toBe('/learn/a');
  });

  it('appends dates with & when back already has a query', () => {
    expect(
      getRedirectUrl({
        ...base,
        back: '/stay/create?listing=1',
        start: '2026-10-21',
        end: '2026-10-23',
        adults: '2',
        useTokens: 'false',
      }),
    ).toBe(
      '/stay/create?listing=1&start=2026-10-21&end=2026-10-23&adults=2&useTokens=false',
    );
  });

  it('keeps an encoded value in back intact and appends source once', () => {
    expect(
      getRedirectUrl({
        ...base,
        back: '/subscriptions/checkout?note=a%26b',
        source: '/learn/a',
      }),
    ).toBe('/subscriptions/checkout?note=a%26b&source=%2Flearn%2Fa');
  });
});

describe('getSignupRedirectUrl', () => {
  it('follows an on-site back with source', () => {
    expect(getSignupRedirectUrl('/subscriptions/checkout', '/learn/a')).toBe(
      '/subscriptions/checkout?source=%2Flearn%2Fa',
    );
  });

  it('falls back to /settings for an off-site back', () => {
    expect(getSignupRedirectUrl('//elsewhere.example', undefined)).toBe(
      '/settings',
    );
  });
});
