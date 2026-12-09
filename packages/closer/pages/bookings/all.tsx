import Head from 'next/head';

import Bookings from '../../components/Bookings';
import BookingsFilter from '../../components/BookingsFilter';
import AdminLayout from '../../components/Dashboard/AdminLayout';
import FeatureNotEnabled from '../../components/FeatureNotEnabled';
import Heading from '../../components/ui/Heading';

import { NextPageContext } from 'next';
import { useTranslations } from 'next-intl';

import config from '../../configCached';
import { useAuth } from '../../contexts/auth';
import { useHostBookingList } from '../../hooks/useHostBookingList';
import { canSeeAllBookings } from '../../utils/booking.helpers';
import { parseMessageFromError } from '../../utils/common';
import { isFeatureEnvEnabled } from '../../utils/featureRegistry';
import {
  clearedFilters,
  hasNarrowingFilters,
} from '../../utils/hostBookingList';
import PageNotFound from '../not-found';

interface Props {
  bookingConfig: any;
}

const AllBookingsRequestsPage = ({ bookingConfig }: Props) => {
  const t = useTranslations();
  const isBookingEnabled =
    bookingConfig?.enabled && isFeatureEnvEnabled('booking');

  const { user } = useAuth();

  const list = useHostBookingList();

  if (!canSeeAllBookings(user)) {
    return <PageNotFound error="User may not access" />;
  }

  if (!isBookingEnabled) {
    return <FeatureNotEnabled feature="booking" />;
  }

  return (
    <>
      <Head>
        <title>{t('booking_requests_title_all')}</title>
      </Head>

      <AdminLayout>
        <Heading level={2}>{t('booking_requests_title_all')}</Heading>
        <BookingsFilter
          filters={list.filters}
          onChange={list.setFilters}
          searchTerm={list.searchTerm}
          onSearchTermChange={list.setSearchTerm}
          isSearching={list.isSearching}
          isIdSearch={list.isIdSearch}
        />
        <Bookings
          query={list.query}
          setPage={list.setPage}
          page={list.page}
          bookingConfig={bookingConfig}
          onSearchAll={
            !list.isIdSearch && hasNarrowingFilters(list.filters)
              ? () => list.setFilters(clearedFilters(list.filters))
              : undefined
          }
        />
      </AdminLayout>
    </>
  );
};

AllBookingsRequestsPage.getInitialProps = async (context: NextPageContext) => {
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

export default AllBookingsRequestsPage;
