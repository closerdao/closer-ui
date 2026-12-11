/**
 * @jest-environment node
 */
import { NextResponse } from 'next/server';

import { appRouterHomeMiddleware } from '../appRouterHomeMiddleware';

jest.mock('next/server', () => ({
  NextResponse: { next: jest.fn(), redirect: jest.fn(), rewrite: jest.fn() },
}));

// What Next hands the proxy once i18n has taken the locale off the path.
const request = (url: string, pathname: string, locale: string) =>
  ({ url, nextUrl: { pathname, locale, href: url } }) as never;

afterEach(() => jest.clearAllMocks());

it.each([
  ['https://village.example/', 'en', 'https://village.example/home/en'],
  ['https://village.example/pt', 'pt', 'https://village.example/home/pt'],
])('serves %s from the App Router home', (url, locale, target) => {
  appRouterHomeMiddleware(request(url, '/', locale));
  expect(NextResponse.rewrite).toHaveBeenCalledWith(new URL(target));
});

it('leaves every other page to the trailing-slash middleware', () => {
  appRouterHomeMiddleware(
    request('https://village.example/stay', '/stay', 'en'),
  );
  expect(NextResponse.rewrite).not.toHaveBeenCalled();
  expect(NextResponse.next).toHaveBeenCalled();
});
