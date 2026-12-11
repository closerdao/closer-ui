// Pure, so the App Router's server i18n config can import it without the client catalog loaders.
export type CatalogKey =
  | 'lios:en'
  | 'lios:pl'
  | 'tdf:en'
  | 'tdf:pt'
  | 'earthbound:en'
  | 'closer:en'
  | 'village:en'
  | 'village:pt'
  | 'village:pl';

const VILLAGE_LOCALES = ['en', 'pt', 'pl'];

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
      return VILLAGE_LOCALES.includes(locale ?? '')
        ? (`village:${locale}` as CatalogKey)
        : 'village:en';
  }
}
