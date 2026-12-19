import { useSyncExternalStore } from 'react';

import {
  type CookieConsent,
  getCookieConsent,
  subscribeToCookieConsent,
} from '../utils/cookieConsent';

const getServerSnapshot = () => null;

// Null on the server and during hydration, so server and client markup match.
export const useCookieConsent = (): CookieConsent | null =>
  useSyncExternalStore(
    subscribeToCookieConsent,
    getCookieConsent,
    getServerSnapshot,
  );
