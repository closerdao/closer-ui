import Head from 'next/head';

import FeatureNotEnabled from '../../components/FeatureNotEnabled';
import UserBookings from '../../components/UserBookings';

import { NextPageContext } from 'next';
import { useTranslations } from 'next-intl';

import config from '../../configCached';
import { useAuth } from '../../contexts/auth';
import { BookingConfig } from '../../types';
import { parseMessageFromError } from '../../utils/common';
import { isFeatureEnvEnabled } from '../../utils/featureRegistry';
import PageNotFound from '../not-found';

interface Props {
  bookingConfig: BookingConfig;
}

const BookingsDirectory = ({ bookingConfig }: Props) => {
  const t = useTranslations();
  const isBookingEnabled =
    bookingConfig?.enabled && isFeatureEnvEnabled('booking');
  const { user } = useAuth();

  if (!isBookingEnabled) {
    return <FeatureNotEnabled feature="booking" />;
  }

  if (!user) {
    return <PageNotFound error="User not logged in." />;
  }

  return (
    <>
      <Head>
        <title>{t('bookings_title')}</title>
        <meta name="robots" content="noindex, nofollow" />
      </Head>

      <UserBookings
        user={user}
        bookingConfig={bookingConfig}
        hideExportCsv={true}
      />
    </>
  );
};

BookingsDirectory.getInitialProps = async (context: NextPageContext) => {
  try {
    const bookingConfig = config.booking;
    return {
      bookingConfig,
    };
  } catch (err) {
    return {
      bookingConfig: config.booking,
      error: parseMessageFromError(err),
    };
  }
};

export default BookingsDirectory;
