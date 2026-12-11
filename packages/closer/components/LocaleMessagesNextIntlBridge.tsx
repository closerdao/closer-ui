import { useRouter } from 'next/router';

import { ReactNode, useState } from 'react';

import { NextIntlClientProvider } from 'next-intl';

import { catalogKey } from '../utils/catalogKey';
import { CatalogLoader, useCatalog } from '../utils/localeCatalogs';

type Props = {
  children: ReactNode;
  timeZone: string;
  onError?: (error: Error & { code?: string }) => void;
};

export default function LocaleMessagesNextIntlBridge({
  children,
  timeZone,
  onError,
}: Props) {
  const router = useRouter();
  const locale = router.locale || 'en';
  const catalog = catalogKey(locale, process.env.NEXT_PUBLIC_APP_NAME);
  const messages = useCatalog(catalog);
  // A locale switch keeps the previous text on screen until the new catalog arrives.
  const [shown, setShown] = useState(messages);
  if (messages && messages !== shown) setShown(messages);

  return (
    <NextIntlClientProvider
      locale={locale}
      messages={messages ?? shown ?? {}}
      timeZone={timeZone}
      onError={(error) => {
        // next-intl's default onError logs missing/invalid messages. Supplying
        // our own handler replaces that default, so a missing key would render
        // as the raw key path with nothing in the console. Keep the log (dev
        // only, to avoid noisy production consoles) before delegating.
        if (process.env.NODE_ENV !== 'production') {
          console.error(error);
        }
        onError?.(error as Error & { code?: string });
      }}
    >
      <CatalogLoader catalog={catalog} />
      {children}
    </NextIntlClientProvider>
  );
}
