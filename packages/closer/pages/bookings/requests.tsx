import Head from 'next/head';

import { useMemo, useState } from 'react';

import Bookings from '../../components/Bookings';
import BookingsSearchBar from '../../components/BookingsSearchBar';
import AdminLayout from '../../components/Dashboard/AdminLayout';
import FeatureNotEnabled from '../../components/FeatureNotEnabled';
import Heading from '../../components/ui/Heading';

import { NextPageContext } from 'next';
import { useTranslations } from 'next-intl';

import config from '../../configCached';
import { BOOKINGS_PER_PAGE } from '../../constants';
import { useAuth } from '../../contexts/auth';
import { canSeeAllBookings } from '../../utils/booking.helpers';
import { BookingListQuery, useBookingSearch } from '../../utils/bookings';
import { parseMessageFromError } from '../../utils/common';
import { isFeatureEnvEnabled } from '../../utils/featureRegistry';
import { exactBookingId } from '../../utils/hostBookingList';
import PageNotFound from '../not-found';

const loadTime = new Date();

interface Props {
  bookingConfig: any;
}

const BookingsRequests = ({ bookingConfig }: Props) => {
  const t = useTranslations();
  const isBookingEnabled =
    bookingConfig?.enabled && isFeatureEnvEnabled('booking');

  const { user } = useAuth();
  const [page, setPage] = useState(1);
  const [searchTerm, setSearchTerm] = useState('');
  const { search, isSearching } = useBookingSearch(searchTerm);

  const query = useMemo<BookingListQuery>(() => {
    const id = exactBookingId(search);
    const paging = { limit: BOOKINGS_PER_PAGE, page };
    return {
      hostList: id
        ? { search: id, ...paging }
        : {
            needsHostAction: true,
            endAfter: loadTime.toISOString(),
            search,
            sortBy: '-created',
            ...paging,
          },
    };
  }, [search, page]);

  if (!canSeeAllBookings(user)) {
    return <PageNotFound error="User may not access" />;
  }

  if (!isBookingEnabled) {
    return <FeatureNotEnabled feature="booking" />;
  }

  return (
    <>
      <Head>
        <title>{t('booking_requests_title')}</title>
      </Head>

      <AdminLayout>
        <div className="max-w-screen-xl flex flex-col gap-10">
          <Heading level={1}>{t('booking_requests_title')}</Heading>

          <BookingsSearchBar
            value={searchTerm}
            onChange={(term) => {
              setSearchTerm(term);
              setPage(1);
            }}
            isSearching={isSearching}
            placeholder={t('bookings_host_search_placeholder')}
            className="max-w-md"
          />

          <Bookings
            query={query}
            setPage={setPage}
            page={page}
            bookingConfig={bookingConfig}
          />
        </div>
      </AdminLayout>
    </>
  );
};

BookingsRequests.getInitialProps = async (context: NextPageContext) => {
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

export default BookingsRequests;
