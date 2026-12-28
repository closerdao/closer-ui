import posthog from 'posthog-js';
import type { CaptureResult, PostHogConfig, Properties } from 'posthog-js';

import type {
  PendingIdentity,
  PlatformConfig,
  PostHogWithLoadedFlag,
} from '../types/analytics';
import { getCookieConsent } from './cookieConsent';

/**
 * Single shared PostHog project for every Closer app (custom villages and the
 * generic village-app). Per-village splitting is done with the `app`
 * super-property, not separate projects.
 *
 * The `phc_` project API key is public by design (it can only send events and
 * evaluate flags), so it is safe to hardcode as a default here. Per
 * deployment, `NEXT_PUBLIC_POSTHOG_KEY` / `NEXT_PUBLIC_POSTHOG_HOST` override.
 */
export const DEFAULT_POSTHOG_KEY =
  'phc_sUZtotVwTqzq5YjsYcF6XQCpNLofosijB6bjnLoK7LDX';
export const DEFAULT_POSTHOG_HOST = 'https://eu.i.posthog.com';
export const POSTHOG_UI_HOST = 'https://eu.posthog.com';
/** Same-origin path proxied to PostHog by `posthogRewrites()` (dodges ad blockers). */
export const POSTHOG_INGEST_PATH = '/ingest';

/**
 * Query params that carry secrets or financial data: `/login/set-password`
 * receives account-recovery and signup tokens (the latter a JWT holding the
 * email), `/stripe-connect/callback` receives the OAuth code, and the bank
 * transfer flow hands `/sale/:id` the payer's IBAN and memo code. PostHog
 * masks these in `$current_url`, `$referrer`, the initial-URL person
 * properties, heatmap URLs and session-replay URLs, alongside its built-in
 * personal-data params.
 */
export const SENSITIVE_QUERY_PARAMS = [
  'reset_token',
  'signup_token',
  'code',
  'ibanNumber',
  'memoCode',
];
/** Elements carrying this attribute are masked in session replays. */
export const POSTHOG_MASK_ATTR = 'data-ph-mask';
export const POSTHOG_MASK_SELECTOR = `[${POSTHOG_MASK_ATTR}]`;
/**
 * PostHog's own opt-out class: autocapture, rageclick and dead-click events
 * are dropped when the clicked element or any ancestor carries it. The
 * replay `blockSelector` above does not affect autocapture, so PII displays
 * need both.
 */
export const POSTHOG_NO_CAPTURE_CLASS = 'ph-no-capture';

/** `mailto:` / `tel:` links leak the address through the href alone. */
const CONTACT_HREF_RE = /^(?:mailto|tel):/i;
/** Deliberately loose — a false positive costs one redacted label. */
const EMAIL_RE = /[^\s@]+@[^\s@]+\.[^\s@]+/;
// Stricter than EMAIL_RE so `pkg@1.2.3` and `@scope/pkg` in stack frames survive.
const REPORT_EMAIL_RE =
  /[\w.%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}/g;
/** A run of 7+ digits, allowing the usual phone separators between them. */
const PHONE_RE = /(?:\d[\s()+-]*){7,}/;
const REDACTED = '[redacted]';

const isContactText = (text: string): boolean =>
  EMAIL_RE.test(text) || PHONE_RE.test(text);

/** Query params carrying other people's contact details; the key is kept, the value dropped. */
const URL_PII_PARAMS = ['friendEmails'];
const URL_PII_PARAM_RE = new RegExp(
  `([?&](?:${URL_PII_PARAMS.join('|')})=)[^&#]*`,
  'g',
);
const URL_PII_HINT_RE = new RegExp(`(?:${URL_PII_PARAMS.join('|')})=`);

const scrubUrlPiiParams = (props: Record<string, unknown> | undefined) => {
  if (!props) return;
  for (const key in props) {
    const value = props[key];
    if (typeof value === 'string' && URL_PII_HINT_RE.test(value)) {
      props[key] = value.replace(URL_PII_PARAM_RE, '$1redacted');
    }
  }
};

const EXCEPTION_EVENT = '$exception';
/** Error reports carry free text (messages, stacks, the component stack) in these properties. */
const isErrorReportKey = (key: string): boolean =>
  key.startsWith('$exception') || key === 'componentStack';
const MIN_PERSONAL_TERM_LENGTH = 3;

let personalTermsRe: RegExp | null = null;

/** The signed-in member's own name parts, removed from error reports; pass nothing on sign-out. */
export const setErrorReportPersonalTerms = (
  terms: (string | null | undefined)[] = [],
): void => {
  const parts = terms
    .flatMap((term) => (term ? [term.trim(), ...term.trim().split(/\s+/)] : []))
    .filter((part) => part.length >= MIN_PERSONAL_TERM_LENGTH)
    .sort((a, b) => b.length - a.length)
    .map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  personalTermsRe = parts.length
    ? new RegExp(
        `(^|[^\\p{L}\\p{N}])(?:${[...new Set(parts)].join('|')})(?![\\p{L}\\p{N}])`,
        'giu',
      )
    : null;
};

const scrubErrorReportText = (text: string, names: boolean): string => {
  const withoutEmails = text.replace(REPORT_EMAIL_RE, REDACTED);
  return names && personalTermsRe
    ? withoutEmails.replace(personalTermsRe, `$1${REDACTED}`)
    : withoutEmails;
};

// Stack frames keep name-like words: a member called "Next" must not break `_next/` paths and source maps.
const scrubErrorReportValue = (value: unknown, names = true): unknown => {
  if (typeof value === 'string') return scrubErrorReportText(value, names);
  if (Array.isArray(value)) {
    return value.map((inner) => scrubErrorReportValue(inner, names));
  }
  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value).map(([key, inner]) => [
        key,
        scrubErrorReportValue(inner, names && key !== 'frames'),
      ]),
    );
  }
  return value;
};

// Reported without a stack, so only the full message can tell where they come from.
const FOREIGN_STACKLESS_ERRORS = [
  /^Script error\.$/,
  /^(?:Non-Error promise rejection captured with value: )?Object Not Found Matching Id:\d+, MethodName:\w+(?:, ParamCount:\d+)?$/,
  /^Invalid call to runtime\.sendMessage\(\)\. Tab not found\.$/,
  /^ResizeObserver loop completed with undelivered notifications\.$/,
];

type ExceptionEntry = {
  value?: string;
  mechanism?: { handled?: boolean };
  stacktrace?: { frames?: { filename?: string; in_app?: boolean }[] };
};

const URL_SCHEME_RE = /^[a-z][a-z\d+.-]*:/i;
const NATIVE_FRAME_RE = /^(?:<anonymous>|\[native code\])$/;

/** Injected code runs under a non-web scheme or as part of the page itself; our bundles load from `/_next/`. */
const isInjectedFile = (
  filename: string,
  inApp: boolean | undefined,
  host: unknown,
): boolean => {
  if (inApp === false && URL_SCHEME_RE.test(filename)) return true;
  const [scheme, , fileHost, root] = filename.split('/');
  return /^https?:$/.test(scheme) && fileHost === host && root !== '_next';
};

const isForeignException = (
  { value, stacktrace }: ExceptionEntry,
  host: unknown,
): boolean => {
  const frames = stacktrace?.frames ?? [];
  if (!frames.length) {
    return FOREIGN_STACKLESS_ERRORS.some((message) =>
      message.test(value ?? ''),
    );
  }
  // Safari reports some of our own errors with native frames only, so those prove nothing.
  const located = frames.filter(
    ({ filename }) => filename && !NATIVE_FRAME_RE.test(filename),
  );
  return (
    located.length > 0 &&
    located.every(({ filename, in_app }) =>
      isInjectedFile(filename!, in_app, host),
    )
  );
};

/** Drops an error only when every exception in its chain is foreign; anything unclear is sent. */
export const dropForeignErrors = (
  event: CaptureResult | null,
): CaptureResult | null => {
  if (event?.event !== EXCEPTION_EVENT) return event;
  const list: ExceptionEntry[] | undefined = event.properties?.$exception_list;
  if (!Array.isArray(list) || !list.length) return event;
  // Handled means our own code chose to report it.
  if (list[0].mechanism?.handled) return event;
  const host = event.properties.$host;
  return list.every((entry) => isForeignException(entry, host)) ? null : event;
};

/**
 * Autocapture reports where an external link points and the text of the
 * clicked element. Member emails and phone numbers are rendered ad hoc
 * across dashboards, so drop them here rather than tagging every anchor —
 * the POSTHOG_MASK_ATTR / POSTHOG_NO_CAPTURE_CLASS pair on a PII display is
 * the first line of defence, this is the net under it.
 *
 * Error reports also lose every email address and the signed-in member's
 * name from their message, stack and component stack.
 *
 * Runs on every event: pure, and allocates nothing on the common path.
 */
export const scrubContactDetails = (
  event: CaptureResult | null,
): CaptureResult | null => {
  const props = event?.properties;
  if (!props) return event;
  scrubUrlPiiParams(props);
  scrubUrlPiiParams(event.$set);
  scrubUrlPiiParams(event.$set_once);
  if (event.event === EXCEPTION_EVENT) {
    for (const key in props) {
      if (isErrorReportKey(key)) props[key] = scrubErrorReportValue(props[key]);
    }
  }
  if (
    typeof props.$external_click_url === 'string' &&
    CONTACT_HREF_RE.test(props.$external_click_url)
  ) {
    delete props.$external_click_url;
  }
  if (typeof props.$el_text === 'string' && isContactText(props.$el_text)) {
    props.$el_text = REDACTED;
  }
  if (Array.isArray(props.$elements)) {
    for (const el of props.$elements) {
      if (!el) continue;
      if (
        typeof el.attr__href === 'string' &&
        CONTACT_HREF_RE.test(el.attr__href)
      ) {
        delete el.attr__href;
      }
      if (typeof el.$el_text === 'string' && isContactText(el.$el_text)) {
        el.$el_text = REDACTED;
      }
    }
  }
  return event;
};

export const getPostHogKey = (): string =>
  process.env.NEXT_PUBLIC_POSTHOG_KEY || DEFAULT_POSTHOG_KEY;

export const getPostHogHost = (): string =>
  process.env.NEXT_PUBLIC_POSTHOG_HOST || DEFAULT_POSTHOG_HOST;

/**
 * Off unless a deployment opts in with NEXT_PUBLIC_POSTHOG_ENABLED=true.
 * Keeps localhost, previews and smoke tests out of the shared project.
 */
export const isPostHogEnabled = (): boolean =>
  process.env.NEXT_PUBLIC_POSTHOG_ENABLED === 'true' && !!getPostHogKey();

export const hasCookieConsent = (): boolean => getCookieConsent() === 'all';

/** Mirrors closer-api's `POSTHOG_SOURCE = 'backend'`. */
export const POSTHOG_SOURCE = 'frontend';

export const getEnvironment = (): string | undefined =>
  process.env.NEXT_PUBLIC_VERCEL_ENV || process.env.NODE_ENV || undefined;

/** Env wins; legacy apps without NEXT_PUBLIC_APP_NAME fall back to config. */
export const getAppName = (
  general?: PlatformConfig | null,
): string | undefined =>
  process.env.NEXT_PUBLIC_APP_NAME || general?.appName || undefined;

/**
 * Super-properties registered on every event. Same keys as closer-api's
 * posthogMiddleware (`platform_name`, `platform_url`, `environment`,
 * `source`) so frontend and backend events filter alike in PostHog.
 */
export const buildPlatformProperties = (
  general?: PlatformConfig | null,
): Properties => {
  const props: Record<string, string | undefined> = {
    app: getAppName(general),
    platform_name: general?.platformName || undefined,
    platform_url:
      process.env.NEXT_PUBLIC_PLATFORM_URL || general?.semanticUrl || undefined,
    environment: getEnvironment(),
    source: POSTHOG_SOURCE,
  };
  return Object.fromEntries(
    Object.entries(props).filter(([, v]) => v !== undefined),
  );
};

let initialised = false;
let platformProperties: Properties = buildPlatformProperties();
let pendingIdentity: PendingIdentity | null = null;

export const buildPostHogConfig = (): Partial<PostHogConfig> => ({
  api_host: POSTHOG_INGEST_PATH,
  ui_host: POSTHOG_UI_HOST,
  defaults: '2026-05-30',
  person_profiles: 'identified_only',
  // Memory-only until the visitor accepts cookies (applyConsentPersistence
  // upgrades this in place) — pre-consent traffic is still captured, but
  // nothing is written to cookies or localStorage.
  persistence: hasCookieConsent() ? 'localStorage+cookie' : 'memory',
  autocapture: true,
  rageclick: true,
  capture_dead_clicks: true,
  capture_heatmaps: true,
  capture_performance: { web_vitals: true },
  capture_exceptions: true,
  enable_recording_console_log: false,
  mask_personal_data_properties: true,
  custom_personal_data_properties: SENSITIVE_QUERY_PARAMS,
  before_send: [dropForeignErrors, scrubContactDetails],
  // Surveys and product tours write localStorage regardless of the
  // `persistence` setting, which would break the pre-consent guarantee the
  // moment one is created in the PostHog UI. Keep them off.
  disable_surveys: true,
  disable_product_tours: true,
  session_recording: {
    maskAllInputs: true,
    blockSelector: POSTHOG_MASK_SELECTOR,
    recordCrossOriginIframes: false,
  },
});

/**
 * Idempotent. No-op on the server or when disabled. Initialises immediately
 * regardless of cookie consent (memory-only persistence pre-consent — see
 * buildPostHogConfig). Returns true if PostHog is live after the call.
 */
export const initPostHog = (general?: PlatformConfig | null): boolean => {
  if (typeof window === 'undefined') return false;
  if (!isPostHogEnabled()) return false;
  platformProperties = buildPlatformProperties(general);
  // Fast refresh reloads this module (resetting `initialised`) without
  // resetting the posthog-js singleton — trust the SDK's own flag too.
  if (initialised || (posthog as PostHogWithLoadedFlag).__loaded) {
    initialised = true;
    posthog.register(platformProperties);
    return true;
  }
  posthog.init(getPostHogKey(), {
    ...buildPostHogConfig(),
    loaded: (ph) => {
      ph.register(platformProperties);
      if (pendingIdentity) {
        ph.identify(pendingIdentity.userId, pendingIdentity.properties);
      }
      const host = window.location.hostname;
      if (host === 'localhost' || host === '127.0.0.1') ph.debug();
    },
  });
  initialised = true;
  return true;
};

/**
 * Called once the visitor accepts cookies: upgrades the live PostHog
 * instance from memory-only to `localStorage+cookie` persistence. PostHog
 * carries the in-memory identity/properties over to the new storage backend.
 */
export const applyConsentPersistence = (): void => {
  if (!hasCookieConsent()) return;
  if (!initialised && !initPostHog()) return;
  posthog.set_config({ persistence: 'localStorage+cookie' });
};

export const identifyUser = (
  userId: string,
  properties: Properties = {},
): void => {
  pendingIdentity = {
    userId,
    properties: { ...properties, app: platformProperties.app },
  };
  if (!initialised) return;
  posthog.identify(pendingIdentity.userId, pendingIdentity.properties);
};

/**
 * Clears the identified user. Skipped for anonymous visitors: `reset()`
 * rotates distinct_id and session id, so calling it on every anonymous page
 * load would split one visitor into a fresh session per navigation.
 */
export const resetUser = (): void => {
  pendingIdentity = null;
  if (!initialised) return;
  if (!posthog._isIdentified()) return;
  posthog.reset();
  posthog.register(platformProperties);
};

export const trackEvent = (event: string, properties?: Properties): void => {
  if (!initialised) return;
  posthog.capture(event, properties);
};

/** The 4 canonical growth events sent to PostHog. Keep this list short. */
export const AnalyticsEvents = {
  USER_SIGNED_UP: 'user_signed_up',
  BOOKING_CREATED: 'booking_created',
  SUBSCRIPTION_STARTED: 'subscription_started',
  TOKEN_PURCHASED: 'token_purchased',
} as const;

export { posthog };
