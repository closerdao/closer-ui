import Head from 'next/head';
import { useRouter } from 'next/router';

import { useEffect } from 'react';

import BookingBackButton from '../../components/BookingBackButton';
import PageError from '../../components/PageError';
import VolunteerOrResidenceApplication from '../../components/VolunteerOrResidenceApplication/VolunteerOrResidenceApplication';
import Heading from '../../components/ui/Heading';
import ProgressBar from '../../components/ui/ProgressBar';

import { useTranslations } from 'next-intl';

import {
  VOLUNTEER_APPLICATION_FUNNEL_STEPS,
  VOLUNTEER_APPLICATION_STEP_TITLE_KEYS,
} from '../../constants/volunteerApplication';
import { useAuth } from '../../contexts/auth';
import { GeneralConfig, Project, VolunteerConfig } from '../../types';
import { getCachedConfig } from '../../utils/cachedConfig.helpers';
import { parseMessageFromError } from '../../utils/common';
import { fetchProjects } from '../../utils/community';
import { isFeatureEnabled } from '../../utils/featureRegistry';
import {
  default as PageNotAllowed,
  default as PageNotFound,
} from '../not-found';

interface Props {
  error: string | null;
  projects: Project[];
}

const ProjectApplicationPage = ({ error, projects }: Props) => {
  const volunteerConfig = getCachedConfig(
    'volunteering',
  ) as VolunteerConfig | null;
  const generalConfig = getCachedConfig('general') as GeneralConfig | null;
  const PLATFORM_NAME = generalConfig?.platformName || '';
  const t = useTranslations();

  const isVolunteerEnabled = isFeatureEnabled('volunteering', {
    volunteering: volunteerConfig,
  });

  const router = useRouter();
  const { isLoading, isAuthenticated } = useAuth();

  useEffect(() => {
    if (!isLoading && !isAuthenticated) {
      router.push(`/login?back=${encodeURIComponent(router.asPath)}`);
    }
  }, [isAuthenticated, isLoading]);

  const goBack = () => {
    router.push('/projects');
  };

  // The null check narrows the config type for the form below; isFeatureEnabled cannot.
  if (!isVolunteerEnabled || !volunteerConfig) {
    return <PageNotFound />;
  }

  if (error) {
    return <PageError error={error} />;
  }

  if (!isAuthenticated) {
    return <PageNotAllowed />;
  }

  return (
    <>
      <Head>
        <title>{`${t(
          'projects_application_title',
        )} - ${PLATFORM_NAME}!`}</title>
      </Head>
      <div className="w-full max-w-screen-sm mx-auto p-8">
        <BookingBackButton onClick={goBack} name={t('buttons_back')} />
        <Heading level={1} className="pb-4 mt-8">
          {t('projects_application_title')}
        </Heading>
        {/* The same funnel the application form shows next, so accommodation
            reads as the step it is — after every form, not before them. */}
        <ProgressBar
          steps={VOLUNTEER_APPLICATION_FUNNEL_STEPS}
          stepTitleKeys={VOLUNTEER_APPLICATION_FUNNEL_STEPS.map(
            (step) =>
              VOLUNTEER_APPLICATION_STEP_TITLE_KEYS[
                step as keyof typeof VOLUNTEER_APPLICATION_STEP_TITLE_KEYS
              ],
          ).filter(Boolean)}
        />

        <VolunteerOrResidenceApplication
          volunteerConfig={volunteerConfig}
          type="residence"
          projects={projects}
        />
      </div>
    </>
  );
};

ProjectApplicationPage.getInitialProps = async () => {
  try {
    const allProjects = (await fetchProjects().catch(() => null)) || [];
    // Filter out projects with status 'done'
    const projects = allProjects.filter(
      (project: Project) => project.status !== 'done',
    );

    return {
      projects,
    };
  } catch (err) {
    console.log('Error', err);
    return {
      error: parseMessageFromError(err),
      projects: [],
    };
  }
};

export default ProjectApplicationPage;
