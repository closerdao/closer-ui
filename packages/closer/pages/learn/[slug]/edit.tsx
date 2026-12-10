import Head from 'next/head';
import { useRouter } from 'next/router';

import EditModel, { EditModelPageLayout } from '../../../components/EditModel';
import Heading from '../../../components/ui/Heading';

import { NextApiRequest, NextPageContext } from 'next';
import { useTranslations } from 'next-intl';

import config from '../../../configCached';
import models from '../../../models';
import { getBearerToken } from '../../../utils/authHeaders.helpers';
import { parseMessageFromError } from '../../../utils/common';
import { isFeatureEnabled } from '../../../utils/featureRegistry';
import { fetchLesson, lessonEditModelBackend } from '../../../utils/lessons';
import PageNotFound from '../../not-found';

interface Props {
  lesson: any;
  error?: string;
  learningHubConfig: { enabled: boolean; value?: any } | null;
}

const EditLessonPage = ({ lesson, error, learningHubConfig }: Props) => {
  const t = useTranslations();
  const router = useRouter();
  const isLearningHubEnabled = isFeatureEnabled('learningHub', {
    learningHub: learningHubConfig,
  });

  if (!isLearningHubEnabled) {
    return <PageNotFound />;
  }

  if (!lesson) {
    return <Heading>{t('events_slug_edit_error')}</Heading>;
  }

  return (
    <>
      <Head>
        <title>{`${t('learn_edit_heading')} ${lesson.name}`}</title>
      </Head>
      <EditModelPageLayout
        title={`${t('learn_edit_heading')} ${lesson.title}`}
        backHref={`/learn/${lesson.slug}`}
        isEdit
      >
        {error && <div className="error-box mb-4">{error}</div>}
        {!process.env.NEXT_PUBLIC_PLATFORM_STRIPE_PUB_KEY && (
          <div className="my-4 error-box italic">
            {t('events_no_stripe_integration')}
          </div>
        )}
        <EditModel
          id={lesson._id}
          endpoint="/lesson"
          fields={models.lesson}
          initialData={lesson}
          onSave={(lesson) => router.push(`/learn/${lesson.slug}`)}
          allowDelete
          deleteButton="Delete Course"
          onDelete={() => router.push('/')}
          {...lessonEditModelBackend()}
        />
      </EditModelPageLayout>
    </>
  );
};

EditLessonPage.getInitialProps = async (context: NextPageContext) => {
  const { req, query } = context;
  try {
    if (!query.slug) {
      throw new Error('No event');
    }

    const lesson = await fetchLesson(String(query.slug), {
      token: getBearerToken(req as NextApiRequest),
    });
    const learningHubConfig = config.learningHub || null;

    return { lesson, learningHubConfig };
  } catch (err) {
    console.log(err);
    return {
      learningHubConfig: null,
      error: parseMessageFromError(err),
    };
  }
};

export default EditLessonPage;
