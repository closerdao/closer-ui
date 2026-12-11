import { NextRequest, NextResponse } from 'next/server';

import {
  MIDDLEWARE_MATCHER,
  trailingSlashMiddleware,
} from './trailingSlashMiddleware';

/** For an app whose home is the App Router's `app/home/[locale]` route: `[locale]` cannot sit at the root beside the Pages Router's `[slug]`. */
export const APP_ROUTER_HOME_MATCHER = ['/', ...MIDDLEWARE_MATCHER];

export function appRouterHomeMiddleware(req: NextRequest) {
  const { pathname, locale } = req.nextUrl;
  // i18n has already taken the locale off: `/pt` arrives as `/` with locale `pt`.
  if (pathname === '/') {
    return NextResponse.rewrite(new URL(`/home/${locale || 'en'}`, req.url));
  }
  return trailingSlashMiddleware(req);
}
