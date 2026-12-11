'use client';

import { useEffect } from 'react';

import { localizeHref } from './localizeHref';

const prefix = (a: HTMLAnchorElement, locale: string) => {
  // The locale switch carries hreflang: its links already name their locale.
  if (a.hasAttribute('hreflang')) return;
  const href = localizeHref(a.getAttribute('href') ?? '', locale);
  if (href) a.setAttribute('href', href);
};

/** Keeps a non-default-locale home's internal links in that locale, as `Link` does in the Pages Router. */
export default function LocaleLinks({ locale }: { locale: string }) {
  useEffect(() => {
    // shortcut: links are fixed up after hydration, so no-JS crawlers see unprefixed hrefs; upgrade to a locale-aware shared Link when more App Router pages land.
    document.querySelectorAll('a').forEach((a) => prefix(a, locale));
    const observer = new MutationObserver((records) => {
      for (const record of records) {
        if (record.target instanceof HTMLAnchorElement)
          prefix(record.target, locale);
        record.addedNodes.forEach((node) => {
          if (!(node instanceof Element)) return;
          if (node instanceof HTMLAnchorElement) prefix(node, locale);
          node.querySelectorAll('a').forEach((a) => prefix(a, locale));
        });
      }
    });
    observer.observe(document.body, {
      subtree: true,
      childList: true,
      attributeFilter: ['href'],
    });
    // The App Router's Link navigates to its own href prop, so plain clicks go to the prefixed one here.
    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0) return;
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as Element | null)?.closest?.('a');
      if (!a || a.target || a.hasAttribute('download')) return;
      if (a.hasAttribute('hreflang')) return;
      const href = a.getAttribute('href') ?? '';
      if (!href.startsWith(`/${locale}`)) return;
      e.preventDefault();
      e.stopPropagation();
      window.location.assign(href);
    };
    document.addEventListener('click', onClick, true);
    return () => {
      observer.disconnect();
      document.removeEventListener('click', onClick, true);
    };
  }, [locale]);
  return null;
}
