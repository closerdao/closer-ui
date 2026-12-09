import Head from 'next/head';

import CurrentBooking from '../../components/CurrentBooking';
import AdminLayout from '../../components/Dashboard/AdminLayout';
import FeatureNotEnabled from '../../components/FeatureNotEnabled';
import Heading from '../../components/ui/Heading';

import { NextPageContext } from 'next';
import { useTranslations } from 'next-intl';

import config from '../../configCached';
import { useAuth } from '../../contexts/auth';
import { canSeeAllBookings } from '../../utils/booking.helpers';
import { parseMessageFromError } from '../../utils/common';
import { isFeatureEnvEnabled } from '../../utils/featureRegistry';
import PageNotFound from '../not-found';

interface Props {
  bookingConfig: any;
}

const CurrentBookings = ({ bookingConfig }: Props) => {
  const t = useTranslations();
  const isBookingEnabled =
    bookingConfig?.enabled && isFeatureEnvEnabled('booking');
  const { user } = useAuth();

  const loadTime = Date.now();
  const dayAsMs = 24 * 60 * 60 * 1000;
  const threeDaysAgo = new Date(loadTime - 3 * dayAsMs);
  const inSevenDays = new Date(loadTime + 7 * dayAsMs);

  if (!canSeeAllBookings(user)) {
    return <PageNotFound error="User may not access" />;
  }

  if (!isBookingEnabled) {
    return <FeatureNotEnabled feature="booking" />;
  }

  return (
    <>
      <Head>
        <title>{t('current_bookings_title')}</title>
      </Head>

      <AdminLayout>
        <div className="max-w-screen-xl flex flex-col gap-10">
          <Heading level={1}>{t('current_bookings_title')}</Heading>

          <CurrentBooking
            leftAfter={threeDaysAgo}
            arriveBefore={inSevenDays}
            bookingConfig={bookingConfig}
          />
        </div>
      </AdminLayout>
    </>
  );
};

CurrentBookings.getInitialProps = async (context: NextPageContext) => {
  try {
    const bookingConfig = config.booking;
    return {
      bookingConfig,
    };
  } catch (err: unknown) {
    return {
      bookingConfig: config.booking,
      error: parseMessageFromError(err),
    };
  }
};

export default CurrentBookings;
