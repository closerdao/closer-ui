import Head from 'next/head';
import Image from 'next/image';
import Link from 'next/link';

import { Heading, LinkButton } from '../../components/ui';

import { MessageCircle } from 'lucide-react';
import { NextPageContext } from 'next';
import { useTranslations } from 'next-intl';

import { useConfig } from '../../hooks/useConfig';
import { GeneralConfig, VolunteerConfig } from '../../types';
import { PageMetaOverride } from '../../types/page';
import { resolveBlockText } from '../../utils/blockI18n';
import { getCachedConfig } from '../../utils/cachedConfig.helpers';
import { isFeatureEnabled } from '../../utils/featureRegistry';
import { formatPageTitle, resolvePlatformName } from '../../utils/platformName';
import {
  fetchPageMetaOverride,
  resolvePageMeta,
} from '../../utils/standardPages';
import PageNotFound from '../not-found';

interface Props {
  pageMeta?: PageMetaOverride | null;
}

const VolunteerOpportunitiesPage = ({ pageMeta }: Props) => {
  const generalConfig = getCachedConfig('general') as GeneralConfig | null;
  const volunteerConfig = getCachedConfig(
    'volunteering',
  ) as VolunteerConfig | null;
  const t = useTranslations();

  const isVolunteerEnabled = isFeatureEnabled('volunteering', {
    volunteering: volunteerConfig,
  });

  const defaultConfig = useConfig();
  const PLATFORM_NAME = resolvePlatformName(generalConfig, defaultConfig);
  const minStayWeeks = Math.round(
    (volunteerConfig?.volunteeringMinStay ?? 28) / 7,
  );

  const meta = resolvePageMeta(pageMeta, {
    title: formatPageTitle(t('volunteers_page_title'), PLATFORM_NAME),
    description: `Join ${PLATFORM_NAME} as a volunteer. Contribute to regenerative community building and gain hands-on experience.`,
  });
  const title = resolveBlockText(meta.title, t);
  const description = resolveBlockText(meta.description, t);

  if (!isVolunteerEnabled) {
    return <PageNotFound />;
  }

  return (
    <div className="max-w-screen-lg mx-auto">
      <Head>
        <title>{title}</title>
        <meta name="description" content={description} />
        <meta property="og:title" content={title} />
        <meta property="og:type" content="website" />
        {meta.ogImage ? (
          <meta property="og:image" content={meta.ogImage} />
        ) : null}
      </Head>
      <main className=" pb-24">
        <section className="w-full flex justify-center max-w-4xl mx-auto mb-4 relative">
          <Image
            alt="Volunteer open call"
            src="/images/tdf-volunteers-open-call.jpg"
            width={1344}
            height={600}
          />
        </section>
        <section className=" w-full flex justify-center">
          <div className="max-w-4xl w-full ">
            <div className="w-full py-2">
              <div className="w-full flex flex-col sm:flex-row gap-4 sm:gap-8">
                <div className="flex gap-1 items-center min-w-[120px]">
                  <Image
                    alt="calendar icon"
                    src="/images/icons/calendar-icon.svg"
                    width={20}
                    height={20}
                  />
                  <label className="text-sm uppercase font-bold flex gap-1">
                    {t('volunteers_any_time')}
                  </label>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section className=" w-full flex justify-center min-h-[400px]">
          <div className="max-w-4xl w-full">
            <div className="flex flex-col sm:flex-row">
              <div className="flex items-start justify-between gap-6 w-full">
                <div className="flex flex-col gap-6 w-full">
                  <div className="flex flex-col sm:flex-row justify-between gap-4 items-center pt-4">
                    <Heading level={1} className="md:text-4xl  font-bold">
                      {t('volunteers_open_call_title')}
                    </Heading>
                    <div className="flex flex-col sm:flex-row gap-2 w-full sm:w-auto">
                      <div className="w-full sm:w-[250px]">
                        <LinkButton href="/volunteer/apply">
                          {t('apply_submit_button')}
                        </LinkButton>
                      </div>
                    </div>
                  </div>
                  <div className="flex flex-col gap-6 max-w-2xl">
                    <p>{t('volunteers_intro_1')}</p>
                    <p>{t('volunteers_intro_2')}</p>
                    <p>{t('volunteers_intro_3')}</p>
                    <p>
                      <strong className="uppercase">
                        {t('volunteers_requirements_label')}
                      </strong>{' '}
                      {t('volunteers_requirements_value', {
                        var: minStayWeeks,
                      })}
                    </p>
                    <p>
                      <strong className="uppercase">
                        {t('volunteers_community_meals_label')}
                      </strong>{' '}
                      {t('volunteers_community_meals_value')}
                    </p>
                    <p>
                      <strong className="uppercase">
                        {t('volunteers_community_culture_label')}
                      </strong>{' '}
                      {t('volunteers_community_culture_value')}
                    </p>

                    <p>{t('volunteers_intro_4')}</p>
                    <Heading level={2}>
                      {t('volunteers_skills_and_qualifications_title')}
                    </Heading>
                    <ul className="mb-4 list-disc pl-5">
                      <li>
                        <strong>{t('volunteers_skill_gardening_label')}</strong>{' '}
                        {t('volunteers_skill_gardening_value')}
                      </li>
                      <li>
                        <strong>
                          {t('volunteers_skill_hospitality_label')}
                        </strong>{' '}
                        {t('volunteers_skill_hospitality_value')}
                      </li>
                      <li>
                        <strong>{t('volunteers_skill_kitchen_label')}</strong>{' '}
                        {t('volunteers_skill_kitchen_value')}
                      </li>
                      <li>
                        <strong>{t('volunteers_skill_building_label')}</strong>{' '}
                        {t('volunteers_skill_building_value')}
                      </li>
                      <li>
                        <strong>
                          {t('volunteers_skill_mushroom_farm_label')}
                        </strong>{' '}
                        {t('volunteers_skill_mushroom_farm_value')}
                      </li>
                      <li>
                        <strong>{t('volunteers_skill_others_label')}</strong>{' '}
                        {t('volunteers_skill_others_value')}
                      </li>
                    </ul>
                    <p>{t('volunteers_commitment', { var: minStayWeeks })}</p>
                    <p>{t('volunteers_expectation')}</p>
                    <p>
                      {t('volunteers_recommend_read')}{' '}
                      <Link
                        href="https://docs.google.com/document/d/177JkHCy0AhplsaEEYpFHBsiI6d4uLk0TgURSKfBIewE/edit?tab=t.0"
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        {t('volunteers_pink_paper')}
                      </Link>
                      , {t('volunteers_pink_paper_details')}
                    </p>
                    <p>
                      {t('volunteers_vision_resonates')}{' '}
                      <Link
                        target="_blank"
                        rel="noopener noreferrer"
                        href="https://docs.google.com/document/d/198vWYEQCC1lELQa8f76Jcw3l3UDiPcBKt04PGFKnUvg/edit?tab=t.0"
                      >
                        {t('volunteers_visitors_guide')}
                      </Link>{' '}
                      {t('volunteers_schedule_call')}{' '}
                      <Link href="mailto:space@traditionaldreamfactory.com">
                        space@traditionaldreamfactory.com
                      </Link>
                      .
                    </p>

                    <div className="mt-8 bg-gray-50 border border-gray-200 rounded-xl p-6">
                      <div className="flex items-start gap-4">
                        <div className="w-10 h-10 bg-[#0088cc] rounded-lg flex items-center justify-center flex-shrink-0">
                          <MessageCircle className="w-5 h-5 text-white" />
                        </div>
                        <div className="flex-1">
                          <p className="font-semibold text-gray-900 mb-1">
                            {t('join_community_title')}
                          </p>
                          <p className="text-sm text-gray-600 mb-4">
                            {t('join_community_description')}
                          </p>
                          <a
                            href="https://t.me/traditionaldreamfactor"
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-2 px-4 py-2 bg-[#0088cc] hover:bg-[#006699] text-white rounded-lg transition-colors text-sm font-medium"
                          >
                            <MessageCircle className="w-4 h-4" />
                            {t('join_community_telegram_button')}
                          </a>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
};

VolunteerOpportunitiesPage.getInitialProps = async (
  _context: NextPageContext,
) => {
  const pageMeta = await fetchPageMetaOverride('/volunteer');
  return { pageMeta };
};

export default VolunteerOpportunitiesPage;
