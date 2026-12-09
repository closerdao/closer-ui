import { NextURL } from 'next/dist/server/web/next-url';
import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

import {
  trailingSlashMiddleware,
  withoutCredentials,
} from '../trailingSlashMiddleware';

jest.mock('next/server', () => ({
  NextResponse: { next: jest.fn(), redirect: jest.fn() },
}));

beforeEach(() => jest.clearAllMocks());

const redirectTarget = (url: string): string => {
  trailingSlashMiddleware({
    nextUrl: new NextURL(url, {
      nextConfig: { i18n: { locales: ['en', 'pt'], defaultLocale: 'en' } },
    }),
    headers: new Headers(),
  } as unknown as NextRequest);
  const [target, status] = (NextResponse.redirect as jest.Mock).mock.calls[0];
  expect(status).toBe(308);
  return target.toString();
};

it('strips first-party credentials from PostHog ingest requests', () => {
  const headers = withoutCredentials(
    new Headers({
      authorization: 'Bearer secret',
      cookie: 'access_token=secret; harmless=value',
      referer: 'https://app.example.com/login/set-password?reset_token=secret',
      'x-request-id': 'request-1',
    }),
  );

  expect(headers.get('x-request-id')).toBe('request-1');
  expect(headers.get('cookie')).toBeNull();
  expect(headers.get('authorization')).toBeNull();
  expect(headers.get('referer')).toBeNull();
});

it('passes stripped headers through Next request-header overrides', () => {
  trailingSlashMiddleware({
    nextUrl: { pathname: '/ingest/e/', search: '' },
    headers: new Headers({
      authorization: 'Bearer secret',
      cookie: 'access_token=secret',
      referer: 'https://app.example.com/sale/1?ibanNumber=DE00',
      'x-request-id': 'request-1',
    }),
  } as NextRequest);

  const forwarded = (NextResponse.next as jest.Mock).mock.calls[0][0].request
    .headers as Headers;
  expect(forwarded.get('x-request-id')).toBe('request-1');
  expect(forwarded.get('cookie')).toBeNull();
  expect(forwarded.get('authorization')).toBeNull();
  expect(forwarded.get('referer')).toBeNull();
});

it('redirects trailing-slash API routes too (matcher no longer excludes /api/)', () => {
  trailingSlashMiddleware({
    nextUrl: new URL('https://village.example/api/foo/'),
    headers: new Headers(),
  } as unknown as NextRequest);

  const [target, status] = (NextResponse.redirect as jest.Mock).mock.calls[0];
  expect(target.toString()).toBe('https://village.example/api/foo');
  expect(status).toBe(308);
});

it.each([
  ['https://village.example/pt/stay/', 'https://village.example/pt/stay'],
  ['https://village.example/stay/', 'https://village.example/stay'],
])('keeps the locale when redirecting %s', (from, to) => {
  expect(redirectTarget(from)).toBe(to);
});

it('keeps trailing-slash redirects same-origin and preserves the query', () => {
  expect(
    redirectTarget('https://village.example//evil.com/?next=%2Fdashboard'),
  ).toBe('https://village.example//evil.com?next=%2Fdashboard');
});
