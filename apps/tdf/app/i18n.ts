import baseEn from 'closer/locales/base-en.json';
import tdfEn from 'closer/locales/tdf/en.json';
import { getRequestConfig } from 'next-intl/server';

// shortcut: English only; a [locale] segment picks the catalog once pt moves over.
export default getRequestConfig(async () => ({
  locale: 'en',
  messages: { ...baseEn, ...tdfEn },
}));
