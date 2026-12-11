import { localizeHref } from './localizeHref';

describe('localizeHref', () => {
  it.each([
    ['/events', '/pt/events'],
    ['/', '/pt'],
    ['/events/a?x=1#y', '/pt/events/a?x=1#y'],
    ['/pt', null],
    ['/pt/stay', null],
    ['/ptx', '/pt/ptx'],
    ['//cdn.example.com/a', null],
    ['https://example.com', null],
    ['#top', null],
    ['/_next/static/a.js', null],
    ['/api/revalidate', null],
  ])('%s → %s', (href, expected) => {
    expect(localizeHref(href, 'pt')).toBe(expected);
  });
});
