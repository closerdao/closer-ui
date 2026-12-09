import Head from 'next/head';
import { useRouter } from 'next/router';

import AdminLayout from '../../components/Dashboard/AdminLayout';
import EditModel, { EditModelPageLayout } from '../../components/EditModel';

import { NextPageContext } from 'next';
import { useTranslations } from 'next-intl';

import config from '../../configCached';
import models from '../../models';
import { foodEditModelBackend, isFoodEnabled } from '../../utils/food';
import PageNotFound from '../not-found';

interface Props {
  bookingConfig: any;
}

const CreateFood = ({ bookingConfig }: Props) => {
  const t = useTranslations();
  const router = useRouter();

  if (!isFoodEnabled(bookingConfig)) {
    return <PageNotFound />;
  }

  return (
    <>
      <Head>
        <title>{t('food_create_title')}</title>
      </Head>
      <AdminLayout>
        <EditModelPageLayout
          title={t('food_create_title')}
          subtitle={t('edit_model_create_intro')}
        >
          <EditModel
            endpoint={'/food'}
            fields={models.food}
            onSave={() => router.push('/food')}
            {...foodEditModelBackend()}
          />
        </EditModelPageLayout>
      </AdminLayout>
    </>
  );
};

CreateFood.getInitialProps = async ({ res }: NextPageContext) => {
  const bookingConfig = config.booking;
  if (res && !isFoodEnabled(bookingConfig)) res.statusCode = 404;
  return { bookingConfig };
};

export default CreateFood;
