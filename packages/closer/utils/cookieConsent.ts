export const COOKIE_CONSENT_KEY = 'CookieConsent';

export type CookieConsent = 'all' | 'necessary';

// 'true' predates the necessary-only choice, so earlier acceptances stay valid.
const STORED_VALUE: Record<CookieConsent, string> = {
  all: 'true',
  necessary: 'necessary',
};
const ONE_YEAR_MS = 365 * 24 * 60 * 60 * 1000;

const listeners = new Set<() => void>();

export const getCookieConsent = (): CookieConsent | null => {
  if (typeof document === 'undefined') return null;
  const stored = document.cookie
    .split(';')
    .map((c) => c.trim())
    .find((c) => c.startsWith(`${COOKIE_CONSENT_KEY}=`))
    ?.slice(COOKIE_CONSENT_KEY.length + 1);
  if (stored === STORED_VALUE.all) return 'all';
  if (stored === STORED_VALUE.necessary) return 'necessary';
  return null;
};

export const setCookieConsent = (choice: CookieConsent): void => {
  const expires = new Date(Date.now() + ONE_YEAR_MS).toUTCString();
  document.cookie = `${COOKIE_CONSENT_KEY}=${STORED_VALUE[choice]}; expires=${expires}; path=/`;
  listeners.forEach((listener) => listener());
};

export const subscribeToCookieConsent = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};
