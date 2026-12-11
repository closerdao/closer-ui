import { notFound } from 'next/navigation';

import { type ComponentType, cache } from 'react';

import CustomCTA from '../components/custom-pages/CustomCTA';
import CustomHero from '../components/custom-pages/CustomHero';
import CustomListing from '../components/custom-pages/CustomListing';
import {
  type SectionBackground,
  getSectionBackgroundClass,
} from '../components/custom-pages/sectionBackground';

import type { Metadata } from 'next';
import type { AbstractIntlMessages } from 'next-intl';
import {
  getMessages,
  getTranslations,
  setRequestLocale,
} from 'next-intl/server';

import type { PageSection } from '../types/page';
import {
  mergeGeneralConfigWithDefaults,
  prepareGeneralConfig,
} from '../utils/app.helpers';
import { resolveBlockText } from '../utils/blockI18nText';
import { type MenuPage, buildPageMenuSections } from '../utils/pageMenu';
import {
  localizePageForVisitor,
  visitorPageFromRecord,
} from '../utils/standardPages';
import Deferred from './Deferred';
import LocaleLinks from './LocaleLinks';
import Providers from './Providers';
import SiteHeader from './SiteHeader';
import UpcomingEvents from './UpcomingEvents';
import { clientMessages } from './clientMessages';
import { loadVillageConfig, serverClient } from './server';

type Params = Promise<{ locale: string }>;
type FooterProps = { config: Record<string, any> };
type BlockProps = {
  settings: any;
  content: any;
  background?: SectionBackground;
  isFirstSection?: boolean;
};

// The blocks the App Router renders; `components/custom-pages/CustomSectionComponent` is the Pages Router's full registry.
const BLOCKS: Record<string, ComponentType<BlockProps>> = {
  hero: CustomHero,
  features: CustomListing,
  listing: CustomListing,
  cta: CustomCTA,
};
const EVENT_BLOCKS = new Set(['upcomingEvents', 'events']);

// Read through the tagged client, which throws on a failed read: Next then keeps the last good page instead of caching the generated default.
const loadHome = cache(async (locale: string) => {
  const page = visitorPageFromRecord(
    '/',
    await serverClient.page.bySlug.query({ slug: '/' }),
  );
  return page ? localizePageForVisitor(page, locale, 'en') : null;
});

const loadGeneral = async () =>
  mergeGeneralConfigWithDefaults((await loadVillageConfig()).general);

/** The `/` route for an app's `app/[locale]/page.tsx`; `locales[0]` is the default, served at `/`. */
export const createHomeRoute = ({
  locales,
  Footer,
}: {
  locales: readonly string[];
  Footer: ComponentType<FooterProps>;
}) => {
  const generateStaticParams = () => locales.map((locale) => ({ locale }));

  const generateMetadata = async ({
    params,
  }: {
    params: Params;
  }): Promise<Metadata> => {
    const { locale } = await params;
    const [page, t] = await Promise.all([
      loadHome(locale),
      getTranslations({ locale }),
    ]);
    if (!page) return {};
    const title = resolveBlockText(page.title ?? '', t);
    const description = resolveBlockText(page.description ?? '', t);
    const url = `${process.env.NEXT_PUBLIC_PLATFORM_URL ?? ''}/`;
    const images = page.ogImage ? [page.ogImage] : undefined;
    return {
      title,
      description: description || undefined,
      alternates: { canonical: url },
      openGraph: { title, description, url, type: 'website', images },
      twitter: { card: 'summary_large_image', title, description, images },
    };
  };

  const Page = async ({ params }: { params: Params }) => {
    const { locale } = await params;
    setRequestLocale(locale);
    const [page, config, general, messages, menuPages, t] = await Promise.all([
      loadHome(locale),
      loadVillageConfig(),
      loadGeneral(),
      getMessages(),
      serverClient.page.list.query({ limit: 100 }),
      getTranslations(),
    ]);
    if (!page) notFound();
    const flat = prepareGeneralConfig(general) ?? {};
    const appName = process.env.NEXT_PUBLIC_APP_NAME ?? '';

    return (
      <Providers
        locale={locale}
        messages={
          clientMessages(
            messages as Record<string, unknown>,
            page.sections,
          ) as AbstractIntlMessages
        }
        timeZone={String(general.timeZone || 'UTC')}
      >
        <SiteHeader
          config={config}
          logo={{
            APP_NAME: appName,
            LOGO_HEADER: flat.LOGO_HEADER,
            PLATFORM_NAME: flat.PLATFORM_NAME,
          }}
          locale={locale}
          locales={locales}
          // shortcut: only the pages flagged for the menu, which is all TDF uses; port GuestMenu's hand-written fallback when a village without them moves here.
          menu={buildPageMenuSections(menuPages as MenuPage[], (value) =>
            resolveBlockText(value, t),
          )}
        />
        <div className="flex-1 flex flex-col relative mx-auto mt-20 w-full bg-background">
          <div className="p-4">
            <main className="w-full">
              {(page.sections ?? []).map((section: PageSection, index) => {
                const key = section._id ?? `${section.type}-${index}`;
                const data = (section.data ?? {}) as Record<string, any>;
                const settings = data.settings ?? {};
                // Gated blocks wait for the email gate, which only the Pages Router has.
                if (settings.gatedByEmail === true) return null;
                const Block = BLOCKS[section.type];
                const block = Block ? (
                  <Block
                    settings={settings}
                    content={data.content ?? {}}
                    background={data.background}
                    isFirstSection={index === 0}
                  />
                ) : EVENT_BLOCKS.has(section.type) ? (
                  <UpcomingEvents appName={appName} />
                ) : null;
                if (!block) {
                  console.warn(
                    `[home] block "${section.type}" has no App Router renderer; skipped`,
                  );
                  return null;
                }
                const bgClass =
                  section.type === 'hero'
                    ? ''
                    : getSectionBackgroundClass(data.background);
                return (
                  <div key={key} className={`w-full ${bgClass}`.trim()}>
                    {block}
                  </div>
                );
              })}
            </main>
          </div>
          <Footer config={{ ...flat, ...config }} />
        </div>
        {locale === locales[0] ? null : <LocaleLinks locale={locale} />}
        <Deferred
          posthogGeneral={{
            appName: general.appName as string | undefined,
            platformName: general.platformName as string | undefined,
            semanticUrl: general.semanticUrl as string | undefined,
          }}
          facebookPixelId={flat.FACEBOOK_PIXEL_ID}
          appName={appName}
        />
      </Providers>
    );
  };

  return { generateStaticParams, generateMetadata, Page };
};
