import Head from 'next/head';

import CreateRoleView from '../../components/CreateRoleView';
import { EditModelPageLayout } from '../../components/EditModel';

import { useTranslations } from 'next-intl';

import { useAuth } from '../../contexts/auth';
import { getCachedConfig } from '../../utils/cachedConfig.helpers';
import { isFeatureEnabled } from '../../utils/featureRegistry';
import Page401 from '../401';
import PageNotFound from '../not-found';

const CreateRole = () => {
  const t = useTranslations();
  const { user } = useAuth();
  const hasSpaceHostRole = user?.roles?.includes('space-host');

  if (!isFeatureEnabled('roles', { roles: getCachedConfig('roles') }))
    return <PageNotFound />;
  if (!hasSpaceHostRole) return <Page401 />;

  return (
    <>
      <Head>
        <title>{t('roles_create_page_title')}</title>
      </Head>
      <EditModelPageLayout
        title={t('roles_create_page_title')}
        subtitle={t('edit_model_create_intro')}
      >
        <CreateRoleView />
      </EditModelPageLayout>
    </>
  );
};

CreateRole.getInitialProps = async () => {
  try {
    return {};
  } catch {
    return {};
  }
};

export default CreateRole;
