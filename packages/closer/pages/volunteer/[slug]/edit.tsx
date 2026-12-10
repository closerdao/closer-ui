import Head from 'next/head';

import { EditModelPageLayout } from '../../../components/EditModel';
import EditVolunteerView from '../../../components/EditVolunteerView';

import { NextPageContext } from 'next';
import { useTranslations } from 'next-intl';

import { Page401 } from '../../..';
import config from '../../../configCached';
import { useAuth } from '../../../contexts/auth';
import { VolunteerOpportunity } from '../../../types';
import { fetchVolunteer } from '../../../utils/community';
import { isFeatureEnabled } from '../../../utils/featureRegistry';
import PageNotFound from '../../not-found';

interface Props {
  volunteer: VolunteerOpportunity;
}

const EditVolunteerOportunity = ({ volunteer }: Props) => {
  const t = useTranslations();
  const { user } = useAuth();
  const hasStewardRole = user?.roles?.includes('steward');

  if (!isFeatureEnabled('volunteering', config)) return <PageNotFound />;
  if (!hasStewardRole) return <Page401 />;
  return (
    <>
      <Head>
        <title>{t('volunteer_edit_page_title')}</title>
      </Head>
      <EditModelPageLayout
        title={t('volunteer_edit_page_title')}
        backHref={`/volunteer/${volunteer.slug}`}
        isEdit
      >
        <EditVolunteerView data={volunteer} />
      </EditModelPageLayout>
    </>
  );
};

EditVolunteerOportunity.getInitialProps = async (context: NextPageContext) => {
  if (context.res && !isFeatureEnabled('volunteering', config))
    context.res.statusCode = 404;
  try {
    const id = context.query.slug;
    const volunteer = await fetchVolunteer(String(id));
    return {
      volunteer,
    };
  } catch (error) {
    console.error(error);
    return {
      volunteer: null,
    };
  }
};

export default EditVolunteerOportunity;
