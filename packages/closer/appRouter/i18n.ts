import { getRequestConfig } from 'next-intl/server';

import { catalogKey } from '../utils/catalogKey';

// The catalogs the Pages Router loads, so both routers show the same strings.
export default getRequestConfig(async ({ requestLocale }) => {
  const locale = (await requestLocale) ?? 'en';
  const [app, catalogLocale] = catalogKey(
    locale,
    process.env.NEXT_PUBLIC_APP_NAME,
  ).split(':');
  const messages = (
    await import(`../generated/locales/${app}/${catalogLocale}.json`)
  ).default;
  return { locale, messages };
});
