/**
 * @jest-environment node
 */
import { unstable_doesMiddlewareMatch as doesMiddlewareMatch } from 'next/experimental/testing/server';

import fs from 'fs';
import path from 'path';

import {
  APP_ROUTER_HOME_MATCHER,
  appRouterHomeMiddleware,
} from '../appRouterHomeMiddleware';
import { MIDDLEWARE_MATCHER } from '../trailingSlashMiddleware';

jest.mock('next/server', () => ({
  NextResponse: { next: jest.fn(), redirect: jest.fn(), rewrite: jest.fn() },
}));

const appsDir = path.resolve(__dirname, '../../../../apps');
const appsWithProxy = fs
  .readdirSync(appsDir)
  .filter((app) => fs.existsSync(path.join(appsDir, app, 'proxy.ts')));

const matches = (url: string) =>
  doesMiddlewareMatch({
    config: { matcher: MIDDLEWARE_MATCHER },
    url: `https://village.example${url}`,
  });

const matchesWithLocales = (url: string) =>
  doesMiddlewareMatch({
    config: { matcher: MIDDLEWARE_MATCHER },
    nextConfig: { i18n: { locales: ['en', 'pt'], defaultLocale: 'en' } },
    url: `https://village.example${url}`,
  });

it('covers every app that ships a proxy.ts', () => {
  expect(appsWithProxy.sort()).toEqual([
    'closer',
    'earthbound',
    'lios',
    'tdf',
    'village-app',
  ]);
});

it.each(appsWithProxy)('%s/proxy.ts uses the shared matcher literal', (app) => {
  const { config, proxy } = require(path.join(appsDir, app, 'proxy.ts'));
  expect(config.matcher).toEqual(
    proxy === appRouterHomeMiddleware
      ? APP_ROUTER_HOME_MATCHER
      : MIDDLEWARE_MATCHER,
  );
});

it('an App Router home also runs for the home page in every locale', () => {
  const homeMatches = (url: string) =>
    doesMiddlewareMatch({
      config: { matcher: APP_ROUTER_HOME_MATCHER },
      nextConfig: { i18n: { locales: ['en', 'pt'], defaultLocale: 'en' } },
      url: `https://village.example${url}`,
    });
  // Next matches `/` as `/en`: i18n adds the default locale first.
  expect(homeMatches('/en')).toBe(true);
  expect(homeMatches('/pt')).toBe(true);
  expect(homeMatches('/pt/events/some-event')).toBe(false);
});

it('runs for trailing-slash pages, API routes and the PostHog ingest proxy', () => {
  expect(matches('/stay/')).toBe(true);
  expect(matches('/members/some-slug/')).toBe(true);
  expect(matches('/pt/stay/')).toBe(true);
  expect(matches('/api/foo/')).toBe(true);
  expect(matches('/ingest/e/')).toBe(true);
});

it('never lets an /ingest request skip credential stripping by extension', () => {
  expect(matches('/ingest')).toBe(true);
  expect(matches('/ingest/static/array.js')).toBe(true);
  expect(matches('/ingest/static/recorder.js')).toBe(true);
  expect(matches('/ingest/static/array.js.map')).toBe(true);
});

// A match makes the client fetch /_next/data per navigation, which Vercel 404s for getInitialProps dynamic routes on Next 16.
it('skips client-side navigation targets and their page data', () => {
  expect(matches('/')).toBe(false);
  expect(matches('/members/some-slug')).toBe(false);
  expect(matches('/pt/events/some-event')).toBe(false);
  expect(matches('/social/some-channel')).toBe(false);
  expect(matches('/_next/data/build-id/en/members/some-slug.json')).toBe(false);
});

it('skips Next internals and static assets', () => {
  expect(matches('/_next/static/chunks/main.js')).toBe(false);
  expect(matches('/static/app.js')).toBe(false);
  expect(matches('/_next/image?url=%2Flogo.png')).toBe(false);
  expect(matches('/logo.png')).toBe(false);
  expect(matches('/images/hero.jpeg')).toBe(false);
  expect(matches('/fonts/inter.woff2')).toBe(false);
  expect(matches('/favicon.ico')).toBe(false);
  expect(matches('/robots.txt')).toBe(false);
  expect(matches('/sitemap.xml')).toBe(false);
});

it("matches the same paths when compiled with the apps' locales", () => {
  expect(matchesWithLocales('/en/members/some-slug/')).toBe(true);
  expect(matchesWithLocales('/en/ingest/decide')).toBe(true);
  expect(matchesWithLocales('/pt/ingest/static/array.js')).toBe(true);
  expect(matchesWithLocales('/en/members/some-slug')).toBe(false);
  expect(matchesWithLocales('/pt/social/some-channel')).toBe(false);
});
