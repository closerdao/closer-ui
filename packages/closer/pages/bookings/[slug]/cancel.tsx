import Head from 'next/head';
import { useRouter } from 'next/router';

import { useEffect, useState } from 'react';

import CancelBooking from '../../../components/CancelBooking';
import CancelCompleted from '../../../components/CancelCompleted';
import FeatureNotEnabled from '../../../components/FeatureNotEnabled';

import { useTranslations } from 'next-intl';

import config from '../../../configCached';
import { useAuth } from '../../../contexts/auth';
import { usePlatform } from '../../../contexts/platform';
import {
  BaseBookingParams,
  BookingConfig,
  CloserCurrencies,
  Price,
} from '../../../types';
import { getBookingPaymentType } from '../../../utils/booking.helpers';
import { loadBooking } from '../../../utils/bookings';
import { parseMessageFromError } from '../../../utils/common';
import { isFeatureEnabled } from '../../../utils/featureRegistry';
import { calculateRefundTotal } from '../../../utils/helpers';
import PageNotAllowed from '../../401';
import PageNotFound from '../../not-found';

interface Props extends BaseBookingParams {
  bookingConfig: BookingConfig | null;
  error?: string;
}

const BookingCancelPage = ({ bookingConfig, error }: Props) => {
  const t = useTranslations();
  const isBookingEnabled = isFeatureEnabled('booking', {
    booking: bookingConfig,
  });

  const router = useRouter();
  const bookingId = router.query.slug;
  const slug = typeof bookingId === 'string' ? bookingId : bookingId?.[0];
  const { platform }: any = usePlatform();
  const booking = slug
    ? (platform.booking.findOne(slug)?.toJS?.() ?? null)
    : null;

  useEffect(() => {
    if (!router.isReady || !slug) return;
    void loadBooking(platform, slug, { force: true });
  }, [router.isReady, slug, platform]);

  const bookingPrice = booking?.total;
  const { isAuthenticated, user } = useAuth();
  const isMember = user?.roles.includes('member');
  const [policy, setPolicy] = useState<any>(null);
  const [isPolicyLoading, setPolicyLoading] = useState(false);
  const [isCancelCompleted, setCancelCompleted] = useState(false);

  const paymentType = getBookingPaymentType({
    useCredits: booking?.useCredits || false,
    useTokens: booking?.useTokens || false,
    rentalFiat: booking?.rentalFiat,
  });

  const refundTotal = calculateRefundTotal({
    bookingStatus: booking?.status,
    fiatPrice: bookingPrice || { val: 0, cur: CloserCurrencies.EUR },
    lines: booking?.priceLock?.lines ?? { food: booking?.foodFiat },
    tokenOrCreditPrice: booking?.rentalToken || {
      val: 0,
      cur: CloserCurrencies.TDF,
    },
    policy,
    startDate: booking?.start,
    paymentType,
  }) as {
    fiat: Price<CloserCurrencies>;
    tokensOrCredits: Price<CloserCurrencies>;
  };

  useEffect(() => {
    if (!user) return;
    setPolicyLoading(true);
    const bookingConfig = config.booking;
    setPolicy({
      lastday: bookingConfig?.cancellationPolicyLastday,
      lastweek: bookingConfig?.cancellationPolicyLastweek,
      lastmonth: bookingConfig?.cancellationPolicyLastmonth,
      default: bookingConfig?.cancellationPolicyDefault,
    });
    setPolicyLoading(false);
  }, [user]);

  if (!isBookingEnabled) {
    return <FeatureNotEnabled feature="booking" />;
  }

  if (!booking || error) {
    return <PageNotFound />;
  }

  if (!isAuthenticated) {
    return <PageNotAllowed />;
  }

  return (
    <>
      <Head>
        <title>{`${bookingId} - ${t('cancel_booking_page_title')}`}</title>
        <meta name="description" content={t('cancel_booking_page_title')} />
        <meta property="og:type" content="booking" />
      </Head>

      {isCancelCompleted ? (
        <CancelCompleted />
      ) : (
        <CancelBooking
          bookingStatus={booking?.status}
          bookingId={bookingId as string}
          policy={policy}
          isMember={isMember || false}
          refundTotal={refundTotal}
          isPolicyLoading={isPolicyLoading}
          setCancelCompleted={setCancelCompleted}
          paymentType={paymentType}
        />
      )}
    </>
  );
};

BookingCancelPage.getInitialProps = async () => {
  try {
    const bookingConfig = config.booking;

    return { bookingConfig };
  } catch (err) {
    return {
      generalConfig: null,
      error: parseMessageFromError(err),
    };
  }
};

export default BookingCancelPage;
