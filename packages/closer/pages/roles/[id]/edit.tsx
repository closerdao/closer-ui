import Head from 'next/head';

import CreateRoleView from '../../../components/CreateRoleView';
import { EditModelPageLayout } from '../../../components/EditModel';

import { NextPageContext } from 'next';
import { useTranslations } from 'next-intl';

import { useAuth } from '../../../contexts/auth';
import { Role } from '../../../types/api';
import { getCachedConfig } from '../../../utils/cachedConfig.helpers';
import { parseMessageFromError } from '../../../utils/common';
import { fetchRole } from '../../../utils/community';
import { isFeatureEnabled } from '../../../utils/featureRegistry';
import Page401 from '../../401';
import PageNotFound from '../../not-found';

interface Props {
  role: Role | null;
  error: string | null;
}

const EditRole = ({ role, error }: Props) => {
  const t = useTranslations();
  const { user } = useAuth();
  const hasSpaceHostRole = user?.roles?.includes('space-host');

  if (!isFeatureEnabled('roles', { roles: getCachedConfig('roles') }))
    return <PageNotFound />;
  if (!hasSpaceHostRole) return <Page401 />;

  if (error) {
    return <div>Error: {error}</div>;
  }

  if (!role) {
    return <div>Role not found</div>;
  }

  return (
    <>
      <Head>
        <title>{t('roles_edit_page_title')}</title>
      </Head>
      <EditModelPageLayout
        title={t('roles_edit_page_title')}
        backHref="/roles"
        isEdit
      >
        <CreateRoleView isEditMode data={role} />
      </EditModelPageLayout>
    </>
  );
};

EditRole.getInitialProps = async (context: NextPageContext) => {
  try {
    const { id } = context.query;
    const role = await fetchRole(String(id)).catch(() => null);

    return { role };
  } catch (err: unknown) {
    return {
      role: null,
      error: parseMessageFromError(err),
    };
  }
};

export default EditRole;
