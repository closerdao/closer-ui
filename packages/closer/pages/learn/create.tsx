import Head from 'next/head';
import { useRouter } from 'next/router';

import EditModel, { EditModelPageLayout } from '../../components/EditModel';

import { useTranslations } from 'next-intl';

import config from '../../configCached';
import models from '../../models';
import { parseMessageFromError } from '../../utils/common';
import { isFeatureEnabled } from '../../utils/featureRegistry';
import { lessonEditModelBackend } from '../../utils/lessons';
import PageNotFound from '../not-found';

interface Props {
  learningHubConfig: { enabled: boolean; value?: any } | null;
}

const CreateLessonPage = ({ learningHubConfig }: Props) => {
  const t = useTranslations();
  const router = useRouter();
  const isLearningHubEnabled = isFeatureEnabled('learningHub', {
    learningHub: learningHubConfig,
  });

  if (!isLearningHubEnabled) {
    return <PageNotFound />;
  }

  return (
    <>
      <Head>
        <title>{t('learn_create_lesson')}</title>
      </Head>
      <EditModelPageLayout
        title={t('learn_create_lesson')}
        subtitle={t('edit_model_create_intro')}
      >
        <EditModel
          endpoint={'/lesson'}
          fields={models.lesson}
          onSave={(lesson) => router.push(`/learn/${lesson.slug}`)}
          {...lessonEditModelBackend()}
        />
      </EditModelPageLayout>
    </>
  );
};

CreateLessonPage.getInitialProps = async () => {
  try {
    const learningHubConfig = config.learningHub || null;
    return {
      learningHubConfig,
    };
  } catch (err: unknown) {
    return {
      learningHubConfig: null,
      error: parseMessageFromError(err),
    };
  }
};

export default CreateLessonPage;
