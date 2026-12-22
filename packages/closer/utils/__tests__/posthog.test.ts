type MockedPostHogInstance = {
  init: jest.Mock;
  capture: jest.Mock;
  identify: jest.Mock;
  reset: jest.Mock;
  register: jest.Mock;
  set_config: jest.Mock;
  debug: jest.Mock;
  _isIdentified: jest.Mock;
  __loaded?: boolean;
};

jest.mock('posthog-js', () => ({
  __esModule: true,
  default: {
    init: jest.fn(),
    capture: jest.fn(),
    identify: jest.fn(),
    reset: jest.fn(),
    register: jest.fn(),
    set_config: jest.fn(),
    debug: jest.fn(),
    _isIdentified: jest.fn(() => false),
  },
}));

// `load()` resets the registry, so the posthog-js mock instance the module
// under test sees is only reachable by re-requiring it after the reset.
let posthog: MockedPostHogInstance;
let mocked: MockedPostHogInstance;

const ENV_KEYS = [
  'NEXT_PUBLIC_POSTHOG_ENABLED',
  'NEXT_PUBLIC_POSTHOG_KEY',
  'NEXT_PUBLIC_POSTHOG_HOST',
  'NEXT_PUBLIC_APP_NAME',
  'NEXT_PUBLIC_PLATFORM_URL',
  'NEXT_PUBLIC_VERCEL_ENV',
] as const;
const saved: Record<string, string | undefined> = {};

const load = (): typeof import('../posthog') => {
  jest.resetModules();
  posthog = require('posthog-js').default as MockedPostHogInstance;
  mocked = posthog;
  return require('../posthog') as typeof import('../posthog');
};

beforeEach(() => {
  ENV_KEYS.forEach((k) => {
    saved[k] = process.env[k];
    delete process.env[k];
  });
  document.cookie = 'CookieConsent=; expires=Thu, 01 Jan 1970 00:00:00 GMT';
  localStorage.clear();
});

afterEach(() => {
  ENV_KEYS.forEach((k) => {
    if (saved[k] === undefined) delete process.env[k];
    else process.env[k] = saved[k];
  });
});

describe('isPostHogEnabled / initPostHog', () => {
  it('is off by default even with a key', () => {
    process.env.NEXT_PUBLIC_POSTHOG_KEY = 'phc_test';
    const ph = load();
    expect(ph.isPostHogEnabled()).toBe(false);
    expect(ph.initPostHog()).toBe(false);
    expect(mocked.init).not.toHaveBeenCalled();
  });

  it('is off when ENABLED=false', () => {
    process.env.NEXT_PUBLIC_POSTHOG_ENABLED = 'false';
    process.env.NEXT_PUBLIC_POSTHOG_KEY = 'phc_test';
    expect(load().isPostHogEnabled()).toBe(false);
  });

  it('falls back to the baked-in project key when no env override is set', () => {
    process.env.NEXT_PUBLIC_POSTHOG_ENABLED = 'true';
    const ph = load();
    expect(ph.getPostHogKey()).toBe(ph.DEFAULT_POSTHOG_KEY);
    expect(ph.DEFAULT_POSTHOG_KEY).toMatch(/^phc_/);
    expect(ph.initPostHog()).toBe(true);
    expect(mocked.init).toHaveBeenCalledWith(
      ph.DEFAULT_POSTHOG_KEY,
      expect.any(Object),
    );
  });

  it('inits once with ENABLED=true and a key, via the /ingest proxy', () => {
    process.env.NEXT_PUBLIC_POSTHOG_ENABLED = 'true';
    process.env.NEXT_PUBLIC_POSTHOG_KEY = 'phc_test';
    const ph = load();
    expect(ph.initPostHog()).toBe(true);
    expect(ph.initPostHog()).toBe(true);
    expect(mocked.init).toHaveBeenCalledTimes(1);
    const [key, config] = mocked.init.mock.calls[0];
    expect(key).toBe('phc_test');
    expect(config.api_host).toBe('/ingest');
    expect(config.ui_host).toBe('https://eu.posthog.com');
    expect(config.person_profiles).toBe('identified_only');
    expect(config.capture_exceptions).toBe(true);
    expect(config.enable_recording_console_log).toBe(false);
    expect(config.mask_personal_data_properties).toBe(true);
    expect(config.custom_personal_data_properties).toEqual([
      'reset_token',
      'signup_token',
      'code',
      'ibanNumber',
      'memoCode',
    ]);
    expect(config.mask_all_text).toBeUndefined();
    expect(config.mask_all_element_attributes).toBeUndefined();
    expect(config.before_send).toEqual([
      ph.dropForeignErrors,
      ph.scrubContactDetails,
    ]);
    expect(config.session_recording.maskAllInputs).toBe(true);
    expect(config.session_recording.maskTextSelector).toBeUndefined();
    expect(config.session_recording.blockSelector).toBe('[data-ph-mask]');
  });

  it('registers the same platform super-properties closer-api uses', () => {
    process.env.NEXT_PUBLIC_POSTHOG_ENABLED = 'true';
    process.env.NEXT_PUBLIC_POSTHOG_KEY = 'phc_test';
    process.env.NEXT_PUBLIC_APP_NAME = 'moos';
    process.env.NEXT_PUBLIC_PLATFORM_URL = 'https://moos.example';
    process.env.NEXT_PUBLIC_VERCEL_ENV = 'production';
    load().initPostHog({
      platformName: 'Moos',
      semanticUrl: 'https://ignored',
    });
    const { loaded } = mocked.init.mock.calls[0][1];
    loaded(posthog);
    expect(mocked.register).toHaveBeenCalledWith({
      app: 'moos',
      platform_name: 'Moos',
      platform_url: 'https://moos.example',
      environment: 'production',
      source: 'frontend',
    });
  });

  it('falls back to the general config for legacy apps without env', () => {
    process.env.NEXT_PUBLIC_POSTHOG_ENABLED = 'true';
    process.env.NEXT_PUBLIC_POSTHOG_KEY = 'phc_test';
    const ph = load();
    ph.initPostHog({
      appName: 'tdf',
      platformName: 'Traditional Dream Factory',
      semanticUrl: 'https://tdf.example',
    });
    const { loaded } = mocked.init.mock.calls[0][1];
    loaded(posthog);
    expect(mocked.register).toHaveBeenCalledWith({
      app: 'tdf',
      platform_name: 'Traditional Dream Factory',
      platform_url: 'https://tdf.example',
      environment: 'test',
      source: 'frontend',
    });
    ph.identifyUser('u1', { roles: ['member'] });
    expect(mocked.identify).toHaveBeenCalledWith('u1', {
      roles: ['member'],
      app: 'tdf',
    });
  });

  it('re-registers platform properties when re-initialised with config', () => {
    process.env.NEXT_PUBLIC_POSTHOG_ENABLED = 'true';
    process.env.NEXT_PUBLIC_POSTHOG_KEY = 'phc_test';
    const ph = load();
    ph.initPostHog();
    ph.initPostHog({ appName: 'moos', platformName: 'MOOS' });
    expect(mocked.init).toHaveBeenCalledTimes(1);
    expect(mocked.register).toHaveBeenLastCalledWith(
      expect.objectContaining({ app: 'moos', platform_name: 'MOOS' }),
    );
  });

  it('omits platform properties it cannot resolve', () => {
    process.env.NEXT_PUBLIC_POSTHOG_ENABLED = 'true';
    process.env.NEXT_PUBLIC_POSTHOG_KEY = 'phc_test';
    load().initPostHog();
    mocked.init.mock.calls[0][1].loaded(posthog);
    expect(mocked.register).toHaveBeenCalledWith({
      environment: 'test',
      source: 'frontend',
    });
  });
});

describe('scrubContactDetails', () => {
  it('drops mailto/tel click urls and hrefs', () => {
    const ph = load();
    const mailto = {
      event: '$autocapture',
      properties: {
        $external_click_url: 'mailto:ada@example.com',
        $elements: [{ tag_name: 'a', attr__href: 'mailto:ada@example.com' }],
        x: 1,
      },
    } as any;
    expect(ph.scrubContactDetails(mailto)?.properties).toEqual({
      $elements: [{ tag_name: 'a' }],
      x: 1,
    });
    const tel = {
      event: '$autocapture',
      properties: {
        $external_click_url: 'tel:+351912345678',
        $elements: [{ tag_name: 'a', attr__href: 'tel:+351912345678' }],
      },
    } as any;
    expect(ph.scrubContactDetails(tel)?.properties).toEqual({
      $elements: [{ tag_name: 'a' }],
    });
    const http = {
      event: '$autocapture',
      properties: {
        $external_click_url: 'https://example.com',
        $elements: [{ tag_name: 'a', attr__href: 'https://example.com' }],
      },
    } as any;
    expect(ph.scrubContactDetails(http)).toBe(http);
    expect(http.properties.$external_click_url).toBe('https://example.com');
    expect(http.properties.$elements[0].attr__href).toBe('https://example.com');
    expect(ph.scrubContactDetails(null)).toBeNull();
  });

  it('redacts an email in $el_text', () => {
    const ph = load();
    const event = {
      event: '$autocapture',
      properties: { $el_text: 'Email ada@example.com' },
    } as any;
    expect(ph.scrubContactDetails(event)?.properties.$el_text).toBe(
      '[redacted]',
    );
  });

  it('redacts a phone number in a nested $elements $el_text', () => {
    const ph = load();
    const event = {
      event: '$autocapture',
      properties: {
        $el_text: 'Emergency contact',
        $elements: [
          { tag_name: 'span', $el_text: 'Ada Lovelace · +351 912 345 678' },
          { tag_name: 'div', $el_text: 'Emergency contact' },
        ],
      },
    } as any;
    const props = ph.scrubContactDetails(event)!.properties;
    expect(props.$el_text).toBe('Emergency contact');
    expect(props.$elements[0].$el_text).toBe('[redacted]');
    expect(props.$elements[1].$el_text).toBe('Emergency contact');
  });

  it('leaves a plain button label untouched', () => {
    const ph = load();
    const event = {
      event: '$autocapture',
      properties: {
        $el_text: 'Book 2 nights',
        $elements: [{ tag_name: 'button', $el_text: 'Book 2 nights' }],
      },
    } as any;
    const props = ph.scrubContactDetails(event)!.properties;
    expect(props.$el_text).toBe('Book 2 nights');
    expect(props.$elements[0].$el_text).toBe('Book 2 nights');
  });

  it("redacts friends' emails from urls but keeps the rest of the query", () => {
    const ph = load();
    const url =
      'https://x.test/stay/create?start=2026-10-13&friendEmails=ada%40example.com%2Cbob%40example.com&isFriendsBooking=true';
    const event = {
      event: '$pageview',
      properties: {
        $current_url: url,
        $referrer: url,
        $pathname: '/stay/create',
      },
      $set: { $current_url: url },
      $set_once: { $initial_current_url: url },
    } as any;
    const scrubbed = ph.scrubContactDetails(event)!;
    const redacted =
      'https://x.test/stay/create?start=2026-10-13&friendEmails=redacted&isFriendsBooking=true';
    expect(scrubbed.properties.$current_url).toBe(redacted);
    expect(scrubbed.properties.$referrer).toBe(redacted);
    expect(scrubbed.properties.$pathname).toBe('/stay/create');
    expect(scrubbed.$set!.$current_url).toBe(redacted);
    expect(scrubbed.$set_once!.$initial_current_url).toBe(redacted);
  });
});

describe('error report scrubbing', () => {
  const report = () =>
    ({
      event: '$exception',
      properties: {
        $exception_list: [
          {
            type: 'Error',
            value: 'Could not load profile of Ada Lovelace <ada@example.com>',
            stacktrace: {
              frames: [
                {
                  filename:
                    'https://x.test/_next/static/chunks/react@19.3.1/pages.js',
                  lineno: 12,
                },
              ],
            },
          },
        ],
        $exception_message: 'ada@example.com is not allowed, Lovelace',
        componentStack: 'in ProfileCard\n in Layout',
        $current_url: 'https://x.test/members/ada',
      },
    }) as any;

  it('removes emails and the signed-in member name from a report', () => {
    const ph = load();
    ph.setErrorReportPersonalTerms(['Ada Lovelace']);
    const props = ph.scrubContactDetails(report())!.properties;

    expect(JSON.stringify(props)).not.toMatch(/ada@example\.com|Lovelace/);
    expect(props.$exception_list[0].value).toBe(
      'Could not load profile of [redacted] <[redacted]>',
    );
    expect(props.$exception_message).toBe(
      '[redacted] is not allowed, [redacted]',
    );
  });

  it('keeps the parts of a report that identify the failure', () => {
    const ph = load();
    ph.setErrorReportPersonalTerms(['Ada Lovelace']);
    const props = ph.scrubContactDetails(report())!.properties;

    expect(props.$exception_list[0].type).toBe('Error');
    expect(props.$exception_list[0].stacktrace.frames[0]).toEqual({
      filename: 'https://x.test/_next/static/chunks/react@19.3.1/pages.js',
      lineno: 12,
    });
    expect(props.componentStack).toBe('in ProfileCard\n in Layout');
  });

  it('leaves stack frames readable when a member name matches a path word', () => {
    const ph = load();
    ph.setErrorReportPersonalTerms(['Next Pages']);
    const event = report();
    event.properties.$exception_list[0].value = 'Next could not sign in';
    event.properties.$exception_list[0].stacktrace.frames[0].filename =
      'https://x.test/_next/static/pages.js?u=next@example.com';
    const entry = ph.scrubContactDetails(event)!.properties.$exception_list[0];

    expect(entry.value).toBe('[redacted] could not sign in');
    expect(entry.stacktrace.frames[0].filename).toBe(
      'https://x.test/_next/static/pages.js?u=[redacted]',
    );
  });

  it('removes emails for signed-out visitors and stops matching a name after sign-out', () => {
    const ph = load();
    ph.setErrorReportPersonalTerms(['Ada Lovelace']);
    ph.setErrorReportPersonalTerms();
    const props = ph.scrubContactDetails(report())!.properties;

    expect(props.$exception_message).toBe(
      '[redacted] is not allowed, Lovelace',
    );
  });

  it('leaves the same text alone on events that are not error reports', () => {
    const ph = load();
    ph.setErrorReportPersonalTerms(['Ada Lovelace']);
    const event = { ...report(), event: 'profile_viewed' };

    expect(ph.scrubContactDetails(event)!.properties.$exception_message).toBe(
      'ada@example.com is not allowed, Lovelace',
    );
  });
});

describe('dropForeignErrors', () => {
  const frames = [{ filename: 'https://x.test/_next/static/chunks/a.js' }];
  const exception = (value: string, stacktrace?: unknown) =>
    ({
      event: '$exception',
      properties: {
        $exception_list: [
          { type: 'Error', value, ...(stacktrace ? { stacktrace } : {}) },
        ],
      },
    }) as any;

  it.each([
    'Error invoking postMessage: Java object is gone',
    'Object Not Found Matching Id:6, MethodName:update, ParamCount:4',
    'Non-Error promise rejection captured with value: Object Not Found Matching Id:6, MethodName:update, ParamCount:4',
    "undefined is not an object (evaluating 'window.ethereum.selectedAddress = undefined')",
    '"browser.storage.session" is undefined',
  ])('drops %s, with or without frames', (value) => {
    const ph = load();
    expect(ph.dropForeignErrors(exception(value))).toBeNull();
    expect(ph.dropForeignErrors(exception(value, { frames }))).toBeNull();
  });

  it('drops "Script error." only when it carries no frames', () => {
    const ph = load();
    const traced = exception('Script error.', { frames });

    expect(ph.dropForeignErrors(exception('Script error.'))).toBeNull();
    expect(
      ph.dropForeignErrors(exception('Script error.', { frames: [] })),
    ).toBeNull();
    expect(ph.dropForeignErrors(traced)).toBe(traced);
  });

  it.each([
    'Could not save: Error invoking postMessage: Java object is gone',
    'Error invoking postMessage: channel closed',
    'Object Not Found Matching Id:6',
    "undefined is not an object (evaluating 'window.ethereum.request')",
    '"browser.storage.session" is undefined in settings',
    'Script error. Please reload',
  ])('still sends our own similar error: %s', (value) => {
    const ph = load();
    const event = exception(value);
    expect(ph.dropForeignErrors(event)).toBe(event);
  });

  it('still sends an error that wraps one of them', () => {
    const ph = load();
    const event = exception('Script error.');
    event.properties.$exception_list.unshift({
      type: 'Error',
      value: 'Checkout failed',
    });
    expect(ph.dropForeignErrors(event)).toBe(event);
  });

  it('leaves other events and empty reports alone', () => {
    const ph = load();
    const other = { ...exception('Script error.'), event: 'trpc_error' };
    const empty = { event: '$exception', properties: {} } as any;
    expect(ph.dropForeignErrors(other)).toBe(other);
    expect(ph.dropForeignErrors(empty)).toBe(empty);
    expect(ph.dropForeignErrors(null)).toBeNull();
  });
});

describe('consent-aware persistence', () => {
  beforeEach(() => {
    process.env.NEXT_PUBLIC_POSTHOG_ENABLED = 'true';
    process.env.NEXT_PUBLIC_POSTHOG_KEY = 'phc_test';
  });

  it('initialises and captures pre-consent, with memory-only persistence', () => {
    const ph = load();
    expect(ph.initPostHog()).toBe(true);
    expect(mocked.init.mock.calls[0][1].persistence).toBe('memory');
    ph.trackEvent('booking_created');
    expect(mocked.capture).toHaveBeenCalledWith('booking_created', undefined);
  });

  it('disables surveys and product tours, which bypass memory persistence', () => {
    load().initPostHog();
    const cfg = mocked.init.mock.calls[0][1];
    expect(cfg.disable_surveys).toBe(true);
    expect(cfg.disable_product_tours).toBe(true);
  });

  it('does not upgrade persistence when consent is absent', () => {
    const ph = load();
    ph.initPostHog();
    ph.applyConsentPersistence();
    expect(mocked.set_config).not.toHaveBeenCalled();
  });

  it('trusts an already-loaded SDK regardless of consent', () => {
    const ph = load();
    posthog.__loaded = true;
    expect(ph.initPostHog()).toBe(true);
    expect(mocked.init).not.toHaveBeenCalled();
    delete posthog.__loaded;
  });

  it('starts persisted when consent cookie already exists', () => {
    document.cookie = 'CookieConsent=true';
    load().initPostHog();
    expect(mocked.init.mock.calls[0][1].persistence).toBe(
      'localStorage+cookie',
    );
  });

  it('upgrades persistence in place when consent is granted after init', () => {
    const ph = load();
    ph.initPostHog();
    ph.identifyUser('u1', { roles: ['member'] });
    expect(mocked.identify).toHaveBeenCalledWith('u1', {
      roles: ['member'],
      app: undefined,
    });
    document.cookie = 'CookieConsent=true';
    ph.applyConsentPersistence();
    expect(mocked.init).toHaveBeenCalledTimes(1);
    expect(mocked.set_config).toHaveBeenCalledWith({
      persistence: 'localStorage+cookie',
    });
  });

  it('does not touch posthog when consent is granted but disabled', () => {
    process.env.NEXT_PUBLIC_POSTHOG_ENABLED = 'false';
    load().applyConsentPersistence();
    expect(mocked.set_config).not.toHaveBeenCalled();
  });
});

describe('identify / reset / track', () => {
  it('no-op when disabled', () => {
    const ph = load();
    ph.identifyUser('u1', { roles: ['member'] });
    ph.resetUser();
    ph.trackEvent('x');
    expect(mocked.identify).not.toHaveBeenCalled();
    expect(mocked.reset).not.toHaveBeenCalled();
    expect(mocked.capture).not.toHaveBeenCalled();
  });

  it('forwards when enabled, attaching app to identify', () => {
    process.env.NEXT_PUBLIC_POSTHOG_ENABLED = 'true';
    process.env.NEXT_PUBLIC_POSTHOG_KEY = 'phc_test';
    process.env.NEXT_PUBLIC_APP_NAME = 'lios';
    const ph = load();
    ph.initPostHog();
    ph.identifyUser('u1', { roles: ['member'] });
    expect(mocked.identify).toHaveBeenCalledWith('u1', {
      roles: ['member'],
      app: 'lios',
    });
    ph.trackEvent('booking_created', { status: 'confirmed' });
    expect(mocked.capture).toHaveBeenCalledWith('booking_created', {
      status: 'confirmed',
    });
    mocked._isIdentified.mockReturnValue(true);
    ph.resetUser();
    expect(mocked.reset).toHaveBeenCalled();
    expect(mocked.register).toHaveBeenLastCalledWith(
      expect.objectContaining({ app: 'lios', source: 'frontend' }),
    );
  });

  it('does not reset an anonymous visitor (would split their session)', () => {
    process.env.NEXT_PUBLIC_POSTHOG_ENABLED = 'true';
    process.env.NEXT_PUBLIC_POSTHOG_KEY = 'phc_test';
    const ph = load();
    ph.initPostHog();
    mocked._isIdentified.mockReturnValue(false);
    ph.resetUser();
    expect(mocked.reset).not.toHaveBeenCalled();
  });
});
