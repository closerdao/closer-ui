import Head from 'next/head';
import { useRouter } from 'next/router';

import AdminLayout from '../../../components/Dashboard/AdminLayout';
import EditModel, { EditModelPageLayout } from '../../../components/EditModel';
import Heading from '../../../components/ui/Heading';

import { NextPageContext } from 'next';
import { useTranslations } from 'next-intl';

import config from '../../../configCached';
import models from '../../../models';
import { parseMessageFromError } from '../../../utils/common';
import { foodEditModelBackend, isFoodEnabled } from '../../../utils/food';
import { trpc } from '../../../utils/trpc';
import PageNotFound from '../../not-found';

interface Props {
  food: any;
  bookingConfig: any;
}

const EditFood = ({ food, bookingConfig }: Props) => {
  const t = useTranslations();
  const router = useRouter();

  if (!isFoodEnabled(bookingConfig)) {
    return <PageNotFound />;
  }

  if (!food) {
    return <Heading>{t('foods_slug_edit_error')}</Heading>;
  }

  return (
    <>
      <Head>
        <title>{`${food.name} - ${t('listings_slug_edit_title')}`}</title>
      </Head>
      <AdminLayout>
        <EditModelPageLayout
          title={`${t('food_edit_option')} ${food.name}`}
          backHref="/food"
          isEdit
        >
          <EditModel
            id={food._id}
            initialData={food}
            endpoint={'/food'}
            fields={models.food}
            onSave={() => router.push('/food')}
            allowDelete
            deleteButton={t('food_delete_option')}
            onDelete={() => router.push('/food')}
            {...foodEditModelBackend()}
          />
        </EditModelPageLayout>
      </AdminLayout>
    </>
  );
};

EditFood.getInitialProps = async ({ query, res }: NextPageContext) => {
  const bookingConfig = config.booking;
  if (!isFoodEnabled(bookingConfig)) {
    if (res) res.statusCode = 404;
    return { bookingConfig };
  }
  try {
    if (!query.slug) {
      throw new Error('No food slug provided');
    }

    const slug = String(query.slug);
    const food = await trpc.food.get
      .query({ idOrSlug: slug })
      .catch(() => undefined);

    return { food, bookingConfig };
  } catch (err: unknown) {
    return {
      error: parseMessageFromError(err),
      bookingConfig,
    };
  }
};

export default EditFood;
