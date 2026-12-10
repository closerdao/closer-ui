import { useRouter } from 'next/router';

import BookingBackButton from '../../../components/BookingBackButton';
import PageError from '../../../components/PageError';
import Heading from '../../../components/ui/Heading';
import ProgressBar from '../../../components/ui/ProgressBar';

import { NextPageContext } from 'next';
import { useTranslations } from 'next-intl';

import config from '../../../configCached';
import { PRODUCT_SALE_STEPS } from '../../../constants';
import { useAuth } from '../../../contexts/auth';
import { Lesson } from '../../../types/lesson';
import { parseMessageFromError } from '../../../utils/common';
import { isFeatureEnabled } from '../../../utils/featureRegistry';
import { fetchLesson } from '../../../utils/lessons';
import PageNotAllowed from '../../401';
import PageNotFound from '../../not-found';

interface Props {
  error?: string;
  lesson: Lesson | null;
  learningHubConfig: { enabled: boolean } | null;
}

const LearnConfirmation = ({ error, learningHubConfig }: Props) => {
  const t = useTranslations();
  const router = useRouter();
  const { slug } = router.query;
  const { isAuthenticated, user } = useAuth();

  const messageHtml = t.raw('learn_course_purchase_confirmation_message');

  const messageWithName = messageHtml.replace(
    '{screenname}',
    `${user?.screenname}`,
  );

  const goBack = () => {
    router.push(`/learn/${slug}`);
  };

  if (!isFeatureEnabled('learningHub', { learningHub: learningHubConfig })) {
    return <PageNotFound />;
  }

  if (!isAuthenticated) {
    return <PageNotAllowed />;
  }

  if (error) {
    return <PageError error={error} />;
  }

  return (
    <>
      <div className="w-full max-w-screen-sm mx-auto p-8">
        <BookingBackButton onClick={goBack} name={t('buttons_back')} />
        <Heading level={1} className="pb-4 mt-8">
          <span>{t('learn_confirmation_title')}</span>
        </Heading>
        <ProgressBar steps={PRODUCT_SALE_STEPS} />

        <div className="mt-16 flex flex-col gap-6">
          <div
            className="rich-text"
            dangerouslySetInnerHTML={{
              __html: messageWithName,
            }}
          />
        </div>
      </div>
    </>
  );
};

LearnConfirmation.getInitialProps = async (context: NextPageContext) => {
  const { query } = context;
  const learningHubConfig = config.learningHub || null;

  try {
    const lesson = await fetchLesson(String(query.slug)).catch(() => undefined);
    return {
      error: null,
      lesson,
      learningHubConfig,
    };
  } catch (err) {
    console.log(err);
    return {
      error: parseMessageFromError(err),
      lesson: null,
      learningHubConfig,
    };
  }
};

export default LearnConfirmation;
