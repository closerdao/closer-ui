import Head from 'next/head';

import { useEffect, useMemo, useState } from 'react';

import BookingActionsDropdown from '../../components/BookingActionsDropdown';
import BookingPeriodCalendar from '../../components/BookingPeriodCalendar';
import AdminLayout from '../../components/Dashboard/AdminLayout';
import Heading from '../../components/ui/Heading';

import { useTranslations } from 'next-intl';

import { MAX_LISTINGS_TO_FETCH } from '../../constants';
import { useAuth } from '../../contexts/auth';
import { useConfig } from '../../hooks/useConfig';
import { Listing } from '../../types';
import { canSeeAllBookings } from '../../utils/booking.helpers';
import { isFeatureEnvEnabled } from '../../utils/featureRegistry';
import { fetchListings } from '../../utils/listings';
import PageNotFound from '../not-found';

const BookingsCalendarPage = () => {
  const t = useTranslations();
  const { enabledConfigs } = useConfig();
  const { user } = useAuth();
  const [listingsRead, setListingsRead] = useState<{
    listings?: Listing[];
    error?: unknown;
  }>({});
  const { listings } = listingsRead;

  useEffect(() => {
    fetchListings({ limit: MAX_LISTINGS_TO_FETCH }).then(
      (result) => setListingsRead({ listings: result }),
      (error) => setListingsRead({ error }),
    );
  }, []);
  const listingOptions = useMemo(
    () =>
      (listings ?? []).map((listing) => ({
        value: listing._id,
        label: listing.name,
      })),
    [listings],
  );

  if (!canSeeAllBookings(user)) {
    return <PageNotFound error="User may not access" />;
  }

  if (
    !isFeatureEnvEnabled('booking') ||
    (enabledConfigs && !enabledConfigs.includes('booking'))
  ) {
    return <PageNotFound />;
  }

  return (
    <>
      <Head>
        <title>{t('booking_calendar')}</title>
      </Head>

      <AdminLayout>
        <main className="flex flex-col w-full">
          <Heading level={1}>{t('booking_calendar')}</Heading>

          <section className="mt-6 flex items-center justify-end">
            <BookingActionsDropdown
              listingOptions={listingOptions}
              showCreateBooking={true}
            />
          </section>

          <div className="mt-6">
            <BookingPeriodCalendar
              listings={listings}
              listingsError={listingsRead.error}
            />
          </div>
        </main>
      </AdminLayout>
    </>
  );
};

export default BookingsCalendarPage;
