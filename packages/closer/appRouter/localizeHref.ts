/** The Pages Router's `/pt` prefix, which the App Router's `Link` does not add: null when the href needs none. */
export const localizeHref = (href: string, locale: string): string | null => {
  if (!href.startsWith('/') || href.startsWith('//')) return null;
  if (/^\/(_next|api|ingest)(\/|$)/.test(href)) return null;
  if (href === `/${locale}` || href.startsWith(`/${locale}/`)) return null;
  return href === '/' ? `/${locale}` : `/${locale}${href}`;
};
