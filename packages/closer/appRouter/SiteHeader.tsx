import Link from 'next/link';

import LogoView from '../components/LogoView';

import { getTranslations } from 'next-intl/server';

import { isFeatureEnabled } from '../utils/featureRegistry';
import type { PageMenuSection } from '../utils/pageMenu';
import SessionMenu, { type HeaderCta } from './SessionMenu';
import type { VillageConfig } from './server';

const resolveCta = (
  cta: string,
  config: VillageConfig,
  t: (key: string) => string,
): HeaderCta => {
  const general = config.general ?? {};
  switch (cta) {
    case 'login':
      return { href: '/login', label: t('navigation_member_login') };
    case 'bookings':
      return isFeatureEnabled('booking', config)
        ? { href: '/stay', label: t('navigation_stay') }
        : null;
    case 'learningHub':
      return isFeatureEnabled('learningHub', config)
        ? { href: '/learn/category/all', label: t('navigation_see_courses') }
        : null;
    case 'events':
      return config.events?.enabled
        ? { href: '/events', label: t('navigation_see_events') }
        : null;
    case 'custom': {
      const href = String(general.primaryCtaCustomUrl ?? '').trim();
      return href
        ? {
            href,
            label:
              String(general.primaryCtaCustomText ?? '').trim() ||
              t('navigation_stay'),
          }
        : null;
    }
    // shortcut: 'application' opens the Pages Router's application modal, so it is left out here; port the modal when an App Router village uses it.
    default:
      return null;
  }
};

/** Server-rendered header: same markup and classes as `components/Navigation`, signed-in state in the `SessionMenu` island. */
export default async function SiteHeader({
  config,
  logo,
  locale,
  locales,
  menu,
}: {
  menu: PageMenuSection[];
  config: VillageConfig;
  logo: { APP_NAME?: string; LOGO_HEADER?: string; PLATFORM_NAME?: string };
  locale: string;
  locales: readonly string[];
}) {
  const t = await getTranslations();
  const general = config.general ?? {};
  const languages: string[] = Array.isArray(config.localization?.languages)
    ? config.localization.languages
    : [];
  const switchable = locales.filter(
    (option) => languages.length === 0 || languages.includes(option),
  );
  const showLocales =
    Boolean(config.localization?.enabled) && switchable.length > 1;

  return (
    <div className="fixed top-0 left-0 right-0 flex flex-col z-50">
      <div className="NavContainer h-20 md:pt-0 bg-dominant shadow">
        <div className="max-w-6xl mx-auto flex justify-between items-center p-4">
          <LogoView config={logo} />
          <div className="w-auto justify-center flex gap-2 items-center">
            {showLocales ? (
              <ul className="flex">
                {switchable.map((option) => (
                  <li
                    key={option}
                    className="uppercase border-r border-gray-200 last:border-r-0 px-1"
                  >
                    <Link
                      href={option === locales[0] ? '/' : `/${option}`}
                      hrefLang={option}
                      prefetch={false}
                      className={`${
                        option === locale
                          ? 'text-accent cursor-default'
                          : 'text-gray-600'
                      } font-accent`}
                    >
                      {option}
                    </Link>
                  </li>
                ))}
              </ul>
            ) : null}
            <SessionMenu
              sections={menu}
              locale={locale}
              visitorCta={resolveCta(
                general.primaryCtaVisitor ?? 'login',
                config,
                t,
              )}
              memberCta={resolveCta(
                general.primaryCtaMember ?? 'bookings',
                config,
                t,
              )}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
