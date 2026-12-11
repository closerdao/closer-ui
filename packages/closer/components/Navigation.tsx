import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useRouter } from 'next/router';

import { useContext, useEffect, useMemo, useState } from 'react';

import { useTranslations } from 'next-intl';

import configCached from '../configCached';
import { useAuth } from '../contexts/auth';
import { useConfig } from '../hooks/useConfig';
import { usePageMenuSections } from '../hooks/usePageMenuSections';
import type { FundraisingMilestone } from '../types/api';
import { isFeatureEnabled } from '../utils/featureRegistry';
import { deriveMemberMenuFeatureFlags } from '../utils/memberMenuFeatureFlags';
import { touchActivity } from '../utils/user';
import ApiUrlWarning from './ApiUrlWarning';
import Logo from './Logo';
import Menu from './MenuContainer';
import ProfilePhoto from './ProfilePhoto';
import { PromptGetInTouchContext } from './PromptGetInTouchContext';
import { Button } from './ui';

const ApplicationModal = dynamic(() => import('./ApplicationModal'), {
  ssr: false,
});
const FundraisingWidget = dynamic(() => import('./FundraisingWidget'), {
  ssr: false,
});
const GuestMenu = dynamic(() => import('./GuestMenu'), { ssr: false });
const MemberMenu = dynamic(() => import('./MemberMenu'), { ssr: false });

const Navigation = () => {
  const t = useTranslations();
  const config = useConfig() || {};
  const APP_NAME = config.APP_NAME;
  const configLoaded = config._configLoaded !== false;

  const { isAuthenticated, user } = useAuth();
  const pageMenuSections = usePageMenuSections(
    Boolean(APP_NAME?.toLowerCase().includes('earthbound')),
  );

  const [navOpen, setNavOpen] = useState(false);
  const [isBookingEnabled, setIsBookingEnabled] = useState(false);
  const [isLearningHubEnabled, setIsLearningHubEnabled] = useState(false);
  const [isEventsEnabled, setIsEventsEnabled] = useState(false);
  const [isApplicationsEnabled, setIsApplicationsEnabled] = useState(false);
  const [applicationsCtaText, setApplicationsCtaText] = useState('');
  const [isFundraiserEnabled, setIsFundraiserEnabled] = useState(false);
  const [fundraisingNavProps, setFundraisingNavProps] = useState<{
    milestones: FundraisingMilestone[];
    amountRaisedPreCampaign?: number | string;
    loansCollectedTotal?: number | string;
  } | null>(null);

  const generalConfig = config?.general ?? {};
  const primaryCtaVisitor = generalConfig.primaryCtaVisitor ?? 'login';
  const primaryCtaMember = generalConfig.primaryCtaMember ?? 'bookings';
  const primaryCtaCustomUrl = generalConfig.primaryCtaCustomUrl ?? '';
  const primaryCtaCustomText = generalConfig.primaryCtaCustomText ?? '';

  const { isOpen: isPromptGetInTouchOpen, setIsOpen: setPromptGetInTouchOpen } =
    useContext(PromptGetInTouchContext);

  useEffect(() => {
    const eventsConfig = configCached.events;
    if (isFeatureEnabled('booking', configCached)) setIsBookingEnabled(true);
    if (isFeatureEnabled('learningHub', configCached)) {
      setIsLearningHubEnabled(true);
    }
    if (eventsConfig?.enabled) setIsEventsEnabled(true);
  }, []);

  useEffect(() => {
    const applicationsConfig = {
      ...configCached.applications,
      ...config?.applications,
    };
    setIsApplicationsEnabled(applicationsConfig?.enabled === true);
    setApplicationsCtaText(applicationsConfig?.ctaText?.trim() || '');
  }, [config?.applications]);

  useEffect(() => {
    if (APP_NAME?.toLowerCase() !== 'tdf') return;
    const fr = {
      ...configCached.fundraiser,
      ...config?.fundraiser,
    };
    if (isFeatureEnabled('fundraiser', { fundraiser: fr })) {
      setIsFundraiserEnabled(true);
      setFundraisingNavProps({
        milestones: fr.milestones ?? [],
        amountRaisedPreCampaign: fr.amountRaisedPreCampaign,
        loansCollectedTotal: fr.loansCollectedTotal,
      });
    }
  }, [APP_NAME, config?.fundraiser]);

  const toggleNav = () => {
    setNavOpen((isOpen) => !isOpen);
  };

  const closeNav = () => {
    setNavOpen(false);
  };

  const router = useRouter();

  const localizationConfig = config?.localization ?? {};
  const enabledLanguages = Array.isArray(localizationConfig.languages)
    ? localizationConfig.languages
    : [];
  // The switcher can only offer locales that were built (next.config.js);
  // an empty `languages` list means all of them.
  const switchableLocales = (router.locales ?? []).filter(
    (locale: string) =>
      enabledLanguages.length === 0 || enabledLanguages.includes(locale),
  );
  const isLocaleSwitchEnabled =
    Boolean(localizationConfig.enabled) && switchableLocales.length > 1;

  useEffect(() => {
    router.events.on('routeChangeComplete', closeNav);
    router.events.on('routeChangeError', closeNav);

    return () => {
      router.events.off('routeChangeComplete', closeNav);
      router.events.off('routeChangeError', closeNav);
    };
  }, [router]);

  useEffect(() => {
    const updateActivity = async () => {
      try {
        if (
          isAuthenticated &&
          document.visibilityState === 'visible' &&
          navigator.onLine !== false
        ) {
          await touchActivity();
        }
      } catch (error) {
        // Silently fail - non-blocking
        console.debug('Activity update failed:', error);
      }
    };

    // Call immediately on mount
    updateActivity();

    // Set up interval for every 5 minutes
    const interval = setInterval(updateActivity, 5 * 60 * 1000);

    // Cleanup interval on unmount
    return () => clearInterval(interval);
  }, [isAuthenticated]);

  const memberMenuFeatureFlags = useMemo(
    () => deriveMemberMenuFeatureFlags(config),
    [config],
  );

  return (
    <>
      <div
        className={`fixed top-0 left-0 right-0 flex flex-col ${
          navOpen ? 'z-[100]' : 'z-50'
        }`}
      >
        <ApiUrlWarning />
        <div className="NavContainer h-20 md:pt-0 bg-dominant shadow">
          <div className="max-w-6xl mx-auto flex justify-between items-center p-4">
            <Logo />

            <div
              className={`${
                configLoaded && APP_NAME === 'closer'
                  ? ' w-full justify-between'
                  : 'w-auto justify-center'
              } flex gap-2  items-center`}
            >
              {configLoaded &&
                APP_NAME &&
                APP_NAME?.toLowerCase().includes('earthbound') && (
                  <div className="flex gap-3 items-center">
                    <ul className="gap-4 hidden sm:flex">
                      <li>
                        <Link href="/">{t('header_nav_home')}</Link>
                      </li>
                      {/* Pages flagged with `showInMenu` replace the fixed links,
                          as they do in the side menu. The header is one row, so
                          the pages of a section are listed in order. */}
                      {pageMenuSections.length > 0 ? (
                        pageMenuSections
                          .flatMap((section) => section.items)
                          .map((item) => (
                            <li key={item.url}>
                              <Link
                                href={item.url}
                                className="whitespace-nowrap"
                              >
                                {item.label}
                              </Link>
                            </li>
                          ))
                      ) : (
                        <>
                          <li>
                            <Link href="/pages/invest">
                              {t('header_nav_invest')}
                            </Link>
                          </li>
                          <li>
                            <Link href="/stay">{t('header_nav_stay')}</Link>
                          </li>
                          <li>
                            <Link href="/pages/community">
                              {t('header_nav_community')}
                            </Link>
                          </li>
                          <li>
                            <Link
                              href="/pages/events"
                              className="whitespace-nowrap"
                            >
                              {t('header_nav_events')}
                            </Link>
                          </li>
                        </>
                      )}
                    </ul>
                    <Button
                      size="small"
                      variant="primary"
                      className="bg-accent-alt border-accent-alt text-secondary-foreground"
                    >
                      <Link href="/#how-to-join">
                        {t('header_nav_join_us')}
                      </Link>
                    </Button>
                  </div>
                )}
              {configLoaded &&
                APP_NAME &&
                APP_NAME?.toLowerCase() === 'closer' && (
                  <div className="flex gap-3 items-center  w-full justify-between">
                    <div className="w-full flex justify-center">
                      <ul className="gap-6 text-sm lg:text-md hidden lg:flex font-medium">
                        <li>
                          <Link href="/villages">
                            {t('header_nav_villages')}
                          </Link>
                        </li>
                        <li>
                          <Link href="/#fund" className="whitespace-nowrap">
                            {t('header_nav_village_fund')}
                          </Link>
                        </li>
                      </ul>
                    </div>
                    <Button
                      onClick={() => {
                        setPromptGetInTouchOpen(true);
                      }}
                      size="small"
                      variant="primary"
                      className="hidden sm:block w-fit rounded-xl border-transparent px-6 font-semibold normal-case tracking-normal shadow-[0_6px_20px_rgba(62,224,143,0.35)]"
                    >
                      {t('header_nav_launch_your_community')}
                    </Button>
                  </div>
                )}

              {configLoaded && isLocaleSwitchEnabled ? (
                <ul className="flex">
                  {switchableLocales.map((locale) => {
                    return (
                      <li
                        className="uppercase  border-r border-gray-200 last:border-r-0 px-1"
                        key={locale}
                      >
                        <Link
                          className={`${
                            router.locale === locale
                              ? 'text-accent cursor-default'
                              : 'text-gray-600 '
                          } font-accent`}
                          href={router.locale === locale ? '#' : router.asPath}
                          locale={locale}
                        >
                          {locale}
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              ) : null}
              {configLoaded &&
                APP_NAME &&
                !APP_NAME?.toLowerCase().includes('earthbound') &&
                APP_NAME?.toLowerCase() !== 'closer' &&
                (() => {
                  const cta = isAuthenticated
                    ? primaryCtaMember
                    : primaryCtaVisitor;
                  if (cta === 'none') return null;
                  if (cta === 'bookings' && !isBookingEnabled) return null;
                  if (cta === 'learningHub' && !isLearningHubEnabled)
                    return null;
                  if (cta === 'events' && !isEventsEnabled) return null;
                  if (cta === 'application' && !isApplicationsEnabled)
                    return null;
                  if (cta === 'custom' && !primaryCtaCustomUrl?.trim())
                    return null;
                  const buttonClass = isLocaleSwitchEnabled
                    ? 'hidden sm:block'
                    : '';
                  if (cta === 'login') {
                    return (
                      <Button
                        key="cta-login"
                        onClick={() => router.push('/login')}
                        size="small"
                        variant="primary"
                        className={buttonClass}
                      >
                        {t('navigation_member_login')}
                      </Button>
                    );
                  }
                  if (cta === 'bookings') {
                    return (
                      <Button
                        key="cta-bookings"
                        onClick={() => router.push('/stay')}
                        size="small"
                        variant="primary"
                        className={buttonClass}
                      >
                        {t('navigation_stay')}
                      </Button>
                    );
                  }
                  if (cta === 'learningHub') {
                    return (
                      <Button
                        key="cta-learningHub"
                        onClick={() => router.push('/learn/category/all')}
                        size="small"
                        variant="primary"
                        className={buttonClass}
                      >
                        {t('navigation_see_courses')}
                      </Button>
                    );
                  }
                  if (cta === 'events') {
                    return (
                      <Button
                        key="cta-events"
                        onClick={() => router.push('/events')}
                        size="small"
                        variant="primary"
                        className={buttonClass}
                      >
                        {t('navigation_see_events')}
                      </Button>
                    );
                  }
                  if (cta === 'application') {
                    return (
                      <Button
                        key="cta-application"
                        onClick={() => setPromptGetInTouchOpen(true)}
                        size="small"
                        variant="primary"
                        className={buttonClass}
                      >
                        {applicationsCtaText || t('navigation_apply_now')}
                      </Button>
                    );
                  }
                  if (cta === 'custom') {
                    const href = primaryCtaCustomUrl.trim();
                    const text =
                      primaryCtaCustomText?.trim() || t('navigation_stay');
                    return (
                      <Button
                        key="cta-custom"
                        onClick={() =>
                          href.startsWith('http')
                            ? window.open(href, '_blank')
                            : router.push(href)
                        }
                        size="small"
                        variant="primary"
                        className={buttonClass}
                      >
                        {text}
                      </Button>
                    );
                  }
                  return null;
                })()}
              {configLoaded &&
                APP_NAME &&
                APP_NAME?.toLowerCase() === 'tdf' &&
                isFundraiserEnabled &&
                fundraisingNavProps && (
                  <div className="w-fit flex-shrink-0">
                    <FundraisingWidget
                      variant="nav"
                      milestones={fundraisingNavProps.milestones}
                      amountRaisedPreCampaign={
                        fundraisingNavProps.amountRaisedPreCampaign
                      }
                      loansCollectedTotal={
                        fundraisingNavProps.loansCollectedTotal
                      }
                    />
                  </div>
                )}
              {configLoaded && isAuthenticated && (
                <Link
                  href={`/members/${user?.slug}`}
                  passHref
                  title="View profile"
                  className="hidden md:flex md:flex-row items-center z-0"
                >
                  <ProfilePhoto user={user} size="10" />
                </Link>
              )}
              <div className="ml-4 pr-4 flex-shrink-0">
                <Menu isOpen={navOpen} toggleNav={toggleNav}>
                  {!navOpen ? null : configLoaded ? (
                    isAuthenticated ? (
                      <MemberMenu {...memberMenuFeatureFlags} />
                    ) : (
                      <GuestMenu />
                    )
                  ) : (
                    <div className="flex items-center justify-center py-8 text-gray-500 text-sm">
                      <span className="animate-pulse">Loading…</span>
                    </div>
                  )}
                </Menu>
              </div>
            </div>
          </div>
        </div>
      </div>
      {/* Outside the nav's stacking context so the overlay covers the page.
        The closer app ships its own bespoke collector in its Layout. */}
      {isApplicationsEnabled &&
        isPromptGetInTouchOpen &&
        APP_NAME?.toLowerCase() !== 'closer' && <ApplicationModal />}
    </>
  );
};

export default Navigation;
