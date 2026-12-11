import dynamic from 'next/dynamic';

import { useSyncExternalStore } from 'react';

import type { AbstractIntlMessages } from 'next-intl';

const loaded: Partial<Record<string, AbstractIntlMessages>> = {};
const listeners = new Set<() => void>();

const Empty = () => null;
const keep = (key: string) => (mod: { default: unknown }) => {
  loaded[key] = mod.default as AbstractIntlMessages;
  listeners.forEach((notify) => notify());
  return Empty;
};

// Each import() must stay literal inside dynamic(): that is how Next lists the chunk in the page HTML and loads it before hydrating.
const loaders = {
  'lios:en': dynamic(() =>
    import('../generated/locales/lios/en.json').then(keep('lios:en')),
  ),
  'lios:pl': dynamic(() =>
    import('../generated/locales/lios/pl.json').then(keep('lios:pl')),
  ),
  'tdf:en': dynamic(() =>
    import('../generated/locales/tdf/en.json').then(keep('tdf:en')),
  ),
  'tdf:pt': dynamic(() =>
    import('../generated/locales/tdf/pt.json').then(keep('tdf:pt')),
  ),
  'earthbound:en': dynamic(() =>
    import('../generated/locales/earthbound/en.json').then(
      keep('earthbound:en'),
    ),
  ),
  'closer:en': dynamic(() =>
    import('../generated/locales/closer/en.json').then(keep('closer:en')),
  ),
  'village:en': dynamic(() =>
    import('../generated/locales/village/en.json').then(keep('village:en')),
  ),
  'village:pt': dynamic(() =>
    import('../generated/locales/village/pt.json').then(keep('village:pt')),
  ),
  'village:pl': dynamic(() =>
    import('../generated/locales/village/pl.json').then(keep('village:pl')),
  ),
};

export type CatalogKey = keyof typeof loaders;

/** Provisioned villages set NEXT_PUBLIC_APP_NAME to their slug and share the brand-neutral village catalog. */
export function catalogKey(
  locale: string | undefined,
  appName: string | undefined,
): CatalogKey {
  switch (appName) {
    case 'lios':
      return locale === 'pl' ? 'lios:pl' : 'lios:en';
    case 'tdf':
      return locale === 'pt' ? 'tdf:pt' : 'tdf:en';
    case 'earthbound':
      return 'earthbound:en';
    case 'closer':
      return 'closer:en';
    default:
      if (locale === 'pt') return 'village:pt';
      if (locale === 'pl') return 'village:pl';
      return 'village:en';
  }
}

const subscribe = (notify: () => void) => {
  listeners.add(notify);
  return () => {
    listeners.delete(notify);
  };
};

/** The catalog once it is loaded; on the server and at hydration it already is. */
export function useCatalog(key: CatalogKey) {
  const read = () => loaded[key];
  return useSyncExternalStore(subscribe, read, read);
}

/** Renders nothing; loads the catalog and, during SSR, ships its chunk with the page. */
export function CatalogLoader({ catalog }: { catalog: CatalogKey }) {
  const Loader = loaders[catalog];
  return <Loader />;
}
