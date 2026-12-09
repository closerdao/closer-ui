import Head from 'next/head';
import { useRouter } from 'next/router';

import { useCallback, useEffect, useMemo, useState } from 'react';

import {
  CardElement,
  Elements,
  useElements,
  useStripe,
} from '@stripe/react-stripe-js';

import AccountingEntityFootnote from '../../../components/AccountingEntityFootnote';
import BookingBackButton from '../../../components/BookingBackButton';
import FeatureNotEnabled from '../../../components/FeatureNotEnabled';
import PageError from '../../../components/PageError';
import {
  type PaymentMethodTab,
  PaymentMethodTabs,
} from '../../../components/PaymentMethodTabs';
import StayVatSummary from '../../../components/StayVatSummary';
import WalletPayButton, {
  WalletPayComplete,
} from '../../../components/WalletPayButton';
import BookingSurface from '../../../components/booking/bookingSurface';
import BookingUnitsNote from '../../../components/booking/bookingUnitsNote';
import { StayAccommodationDiscountSummary } from '../../../components/booking/stayAccommodationDiscountSummary';
import { StayCryptoPaymentSection } from '../../../components/booking/stayCryptoPaymentSection';
import StayPaymentFinalisingNotice from '../../../components/booking/stayPaymentFinalisingNotice';
import { StayPaymentTokenCreditControls } from '../../../components/booking/stayPaymentTokenCreditControls';
import { ErrorMessage, Information } from '../../../components/ui';
import Button from '../../../components/ui/Button';
import Heading from '../../../components/ui/Heading';
import Spinner from '../../../components/ui/Spinner';

import dayjs from 'dayjs';
import { NextPageContext } from 'next';
import { useTranslations } from 'next-intl';

import config from '../../../configCached';
import { useAuth } from '../../../contexts/auth';
import { useConfig } from '../../../hooks/useConfig';
import { useLivePaymentConfig } from '../../../hooks/useLivePaymentConfig';
import { useStayRouteId } from '../../../hooks/useStayRouteId';
import { BookingSettings, GeneralConfig } from '../../../types/api';
import { Listing } from '../../../types/booking';
import { Stay } from '../../../types/stay';
import {
  getBlockchainNetworkName,
  getStablecoinSymbol,
} from '../../../utils/blockchainNetwork';
import {
  getPropertyLocalDateTime,
  isHourlyListing,
} from '../../../utils/booking.helpers';
import { cdn } from '../../../utils/cdn';
import { parseMessageFromError } from '../../../utils/common';
import { fetchListing } from '../../../utils/listings';
import {
  formatPageTitle,
  resolvePlatformName,
} from '../../../utils/platformName';
import { checkoutStayWithStripe } from '../../../utils/stayStripeCheckout';
import {
  FIAT_EPSILON,
  awaitsHeldStake,
  canShowStayTokenCreditPaymentOptions,
  computeCreditsOwed,
  computeFiatOwed,
  computeTokensOwed,
  formatStakeNights,
  formatStayMoney,
  getStay,
  hasLiveModificationPayment,
  isStayAwaitingHostApproval,
  isStayCollectingRemainingFiat,
  isStayPaid,
  isStayTerminal,
  splitStayAdjustment,
} from '../../../utils/stays.api';
import { chargeAccountFromCache } from '../../../utils/stripeAccounts';
import {
  createStripePromise,
  isCardPaymentReady,
} from '../../../utils/stripeConnect.helpers';
import PageNotFound from '../../not-found';

interface Props {
  bookingSettings: BookingSettings | null;
  generalConfig: GeneralConfig | null;
  error?: string;
  messages?: any;
}

function StayPaymentInner({
  stay,
  listing,
  refetchStay,
  userEmail,
  userName,
  cardPaymentReady,
}: {
  stay: Stay;
  listing: Listing | null;
  refetchStay: () => Promise<Stay | null>;
  userEmail: string;
  userName: string;
  cardPaymentReady: boolean;
}) {
  const router = useRouter();
  const t = useTranslations();
  const { user } = useAuth();
  const isMember = Boolean(user?.roles?.includes('member'));
  const { TIME_ZONE } = useConfig() || {};
  const isHourly = Boolean(listing && isHourlyListing(listing));
  const formatDay = (date: string) =>
    isHourly
      ? String(getPropertyLocalDateTime(TIME_ZONE, date))
      : dayjs(date).format('ddd, MMM D, YYYY');
  const stripe = useStripe();
  const elements = useElements();

  const isWeb3BookingEnabled =
    process.env.NEXT_PUBLIC_FEATURE_WEB3_BOOKING === 'true';
  const canPayWithCrypto = isWeb3BookingEnabled;
  const cryptoChain = getBlockchainNetworkName();
  const cryptoStablecoin = getStablecoinSymbol();

  const [actionError, setActionError] = useState<string | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [isFinalising, setIsFinalising] = useState(false);
  const [isCardComplete, setIsCardComplete] = useState(false);
  const [paymentTab, setPaymentTab] = useState<PaymentMethodTab>(
    cardPaymentReady ? 'card' : 'crypto',
  );

  useEffect(() => {
    if (!cardPaymentReady && isWeb3BookingEnabled) {
      setPaymentTab('crypto');
    }
  }, [cardPaymentReady, isWeb3BookingEnabled]);

  const redirectTarget = useMemo(() => {
    if (isStayPaid(stay) && !hasLiveModificationPayment(stay))
      return `/stay/${stay._id}/confirmation` as const;
    if (isStayTerminal(stay)) return `/stay/${stay._id}` as const;
    if (isStayAwaitingHostApproval(stay))
      return `/stay/${stay._id}/pending` as const;
    if (stay.status === 'draft') return `/stay/create/${stay._id}` as const;
    if (!isStayCollectingRemainingFiat(stay)) {
      return `/stay/create/${stay._id}` as const;
    }
    const fiatOwedCheck = computeFiatOwed(stay);
    const tokensOwedCheck = computeTokensOwed(stay);
    const creditsOwedCheck = computeCreditsOwed(stay);
    if (
      fiatOwedCheck <= FIAT_EPSILON &&
      tokensOwedCheck <= 0.005 &&
      creditsOwedCheck <= 0.005
    ) {
      return `/stay/${stay._id}` as const;
    }
    return null;
  }, [stay]);

  useEffect(() => {
    if (!redirectTarget || typeof window === 'undefined') return;
    router.replace(redirectTarget);
  }, [redirectTarget, router]);

  const fiatOwed = computeFiatOwed(stay);
  // The API refuses the card leg of a held change until its token stake is verified.
  const isCardWaitingOnStake = awaitsHeldStake(stay) && fiatOwed > FIAT_EPSILON;
  // A held change's credits are spent by the same settle the card payment triggers.
  const heldCreditsDue = hasLiveModificationPayment(stay)
    ? Math.max(0, Number(stay.pendingModification?.quote?.creditsDelta) || 0)
    : 0;
  const adjustment = splitStayAdjustment(stay.priceLock?.lines.adjustment);
  const fiatCur =
    stay.pendingModification?.quote?.currency ||
    stay.priceLock?.total.cur ||
    stay.fiatTarget?.cur ||
    'EUR';
  const amountLabel = formatStayMoney({
    val: fiatOwed,
    cur: fiatCur,
  });

  const tokensStakedVal = Number(stay.tokensStaked?.val ?? 0);
  const showTokensStakedSummary =
    stay.tokensStaked != null &&
    Number.isFinite(tokensStakedVal) &&
    tokensStakedVal > 0;

  const fiatPaidVal = Number(stay.fiatPaid?.val ?? 0);
  const showFiatPaidRow =
    Number.isFinite(fiatPaidVal) &&
    fiatPaidVal > FIAT_EPSILON &&
    Boolean(stay.fiatPaid);

  const cover =
    listing?.photos && listing.photos.length > 0
      ? `${cdn}${listing.photos[0]}-post-md.jpg`
      : null;

  const handlePay = async () => {
    setActionError(null);
    setIsProcessing(true);
    try {
      if (fiatOwed <= FIAT_EPSILON) {
        return;
      }

      const card = elements?.getElement(CardElement) ?? null;
      if (!card) {
        setActionError(t('stay_create_card_required'));
        return;
      }

      if (!stripe) {
        setActionError(t('stay_create_stripe_not_ready'));
        return;
      }

      const { paymentMethod, error: pmError } =
        await stripe.createPaymentMethod({
          type: 'card',
          card,
          billing_details: { email: userEmail, name: userName },
        });
      if (pmError || !paymentMethod) {
        setActionError(pmError?.message || t('stay_create_card_error'));
        return;
      }

      await checkoutWithPaymentMethod(paymentMethod.id);
    } catch (err) {
      setActionError(parseMessageFromError(err));
    } finally {
      setIsProcessing(false);
    }
  };

  /**
   * Pays for the stay with a payment method, whoever made it — the card field
   * or the wallet sheet above it. `onReadyFor3ds` lets the wallet close its
   * sheet before a challenge is raised, since the two cannot share the screen.
   */
  const checkoutWithPaymentMethod = async (
    paymentMethodId: string,
    onReadyFor3ds?: () => void,
  ): Promise<boolean> => {
    const outcome = await checkoutStayWithStripe({
      stayId: stay._id,
      paymentMethodId,
      stripe,
      onReadyFor3ds,
      change: hasLiveModificationPayment(stay)
        ? stay.pendingModification
        : null,
    });
    if (outcome.status === 'finalising') {
      setIsFinalising(true);
      return true;
    }
    if (outcome.status === 'stripe-not-ready') {
      setActionError(t('stay_create_stripe_not_ready'));
      return false;
    }
    if (outcome.status === 'failed') {
      setActionError(outcome.message || t('stay_create_payment_failed'));
      return false;
    }

    if (outcome.checkout?.needsTokenStake) {
      await refetchStay();
      return true;
    }

    const refreshed = await refetchStay();
    if (
      refreshed &&
      isStayPaid(refreshed) &&
      !hasLiveModificationPayment(refreshed)
    ) {
      router.replace(`/stay/${refreshed._id}/confirmation`);
    }
    return true;
  };

  const handleWalletPayment = async (
    paymentMethodId: string,
    complete: WalletPayComplete,
  ) => {
    setActionError(null);
    setIsProcessing(true);
    try {
      const paid = await checkoutWithPaymentMethod(paymentMethodId, () =>
        complete('success'),
      );
      complete(paid ? 'success' : 'fail');
    } catch (err) {
      complete('fail');
      setActionError(parseMessageFromError(err));
    } finally {
      setIsProcessing(false);
    }
  };

  if (redirectTarget) {
    return (
      <main
        id="main-content"
        className="flex justify-center py-24"
        role="status"
        aria-label={t('stay_create_loading')}
      >
        <Spinner />
      </main>
    );
  }

  return (
    <main
      id="main-content"
      className="w-full max-w-screen-sm mx-auto p-4 md:p-6 pb-24 md:pb-12"
    >
      <div className="relative flex items-center min-h-[2.75rem] mb-4">
        <BookingBackButton
          onClick={() => router.push(`/stay/${stay._id}`)}
          name={t('buttons_back')}
          className="relative z-10"
        />
        <div className="absolute inset-0 flex justify-center items-center pointer-events-none px-4">
          <Heading
            level={1}
            className="text-2xl md:text-3xl pb-0 mt-0 text-center"
          >
            <span>{t('stay_payment_page_title')}</span>
          </Heading>
        </div>
      </div>

      <div className="mt-6 flex flex-col gap-6">
        <BookingSurface
          tone="elevated"
          padding="md"
          as="section"
          aria-labelledby="stay-payment-summary-heading"
        >
          <Heading
            id="stay-payment-summary-heading"
            level={2}
            className="text-base mb-2"
          >
            {t('stay_payment_page_summary_title')}
          </Heading>
          <div className="flex flex-col gap-3">
            <div className="flex gap-3 flex-1 min-w-0">
              {cover && (
                <img
                  src={cover}
                  alt={
                    listing?.name
                      ? t('stay_create_listing_image_alt', {
                          name: listing.name,
                        })
                      : ''
                  }
                  loading="lazy"
                  width={80}
                  height={80}
                  className="w-20 h-20 rounded-lg object-cover flex-shrink-0"
                />
              )}
              <div className="flex-1 min-w-0 flex flex-col gap-1">
                <p className="font-semibold text-gray-900 text-sm break-words leading-snug">
                  {listing?.name || t('stay_create_listing_unknown')}
                </p>
                <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1.5 text-xs">
                  <div>
                    <dt className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                      {t('stay_create_arrival')}
                    </dt>
                    <dd className="text-gray-900 mt-0.5 leading-snug">
                      <time dateTime={stay.start}>{formatDay(stay.start)}</time>
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                      {t('stay_create_departure')}
                    </dt>
                    <dd className="text-gray-900 mt-0.5 leading-snug">
                      <time dateTime={stay.end}>{formatDay(stay.end)}</time>
                    </dd>
                  </div>
                  <div className="sm:col-span-2">
                    <dt className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                      {t('stay_create_guests_label')}
                    </dt>
                    <dd className="text-gray-900 mt-0.5 leading-snug">
                      {t('stay_create_guests_summary', {
                        adults: stay.adults,
                        children: stay.children || 0,
                      })}
                    </dd>
                  </div>
                  <div className="sm:col-span-2">
                    <dt className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                      {t(
                        isHourly
                          ? 'stay_create_hours_label'
                          : 'stay_create_nights_label',
                      )}
                    </dt>
                    <dd className="text-gray-900 mt-0.5 leading-snug">
                      {t(
                        isHourly
                          ? 'stay_create_hours_summary'
                          : 'bookings_dates_nights_selected',
                        { count: stay.duration || 0 },
                      )}
                    </dd>
                  </div>
                </dl>
              </div>
            </div>

            <div className="h-px w-full bg-foreground/[0.08]" />

            {stay.priceLock && (
              <div className="flex flex-col gap-1.5 text-xs text-gray-700 mb-3">
                <div className="flex justify-between gap-2">
                  <span>{t('stay_create_line_accommodation')}</span>
                  <span className="tabular-nums text-gray-900 shrink-0">
                    {formatStayMoney(stay.priceLock.lines.accommodation)}
                  </span>
                </div>
                <StayAccommodationDiscountSummary priceLock={stay.priceLock} />
                {stay.priceLock.lines.utility.val > 0 && (
                  <div className="flex justify-between gap-2">
                    <span>{t('stay_create_line_utility')}</span>
                    <span className="tabular-nums text-gray-900 shrink-0">
                      {formatStayMoney(stay.priceLock.lines.utility)}
                    </span>
                  </div>
                )}
                {stay.priceLock.lines.food.val > 0 && (
                  <div className="flex justify-between gap-2">
                    <span>{t('stay_create_line_food')}</span>
                    <span className="tabular-nums text-gray-900 shrink-0">
                      {formatStayMoney(stay.priceLock.lines.food)}
                    </span>
                  </div>
                )}
                {stay.priceLock.lines.event.val > 0 && (
                  <div className="flex justify-between gap-2">
                    <span>{t('stay_create_line_event')}</span>
                    <span className="tabular-nums text-gray-900 shrink-0">
                      {formatStayMoney(stay.priceLock.lines.event)}
                    </span>
                  </div>
                )}
                {adjustment.unstakedNights ? (
                  <div className="flex justify-between gap-2">
                    <span>
                      {t('stay_line_unstaked_nights', {
                        nights: formatStakeNights(
                          adjustment.unstakedNights.nights,
                        ),
                      })}
                    </span>
                    <span className="tabular-nums text-gray-900 shrink-0">
                      {formatStayMoney(adjustment.unstakedNights)}
                    </span>
                  </div>
                ) : null}
                {adjustment.host ? (
                  <div className="flex justify-between gap-2">
                    <span>{t('stay_create_line_adjustment')}</span>
                    <span className="tabular-nums text-gray-900 shrink-0">
                      {formatStayMoney(adjustment.host)}
                    </span>
                  </div>
                ) : null}
                {/* platformFee is carved out of the lines above, not added on
                    top of them — showing it as its own row read as an extra charge. */}
                {stay.priceLock.appliedCredits.val > 0 && (
                  <div className="flex justify-between gap-2 text-gray-600">
                    <span>{t('stay_create_line_credits_applied')}</span>
                    <span className="tabular-nums shrink-0">
                      −{formatStayMoney(stay.priceLock.appliedCredits)}
                    </span>
                  </div>
                )}
                {stay.priceLock.appliedTokens.val > 0 && (
                  <div className="flex justify-between gap-2 text-gray-600">
                    <span>{t('stay_create_line_tokens_applied')}</span>
                    <span className="tabular-nums shrink-0">
                      −{formatStayMoney(stay.priceLock.appliedTokens)}
                    </span>
                  </div>
                )}
                <div className="flex justify-between gap-2 border-t border-foreground/10 pt-1.5 font-medium text-gray-900">
                  <span>{t('stay_create_line_total')}</span>
                  <span className="tabular-nums shrink-0">
                    {formatStayMoney(stay.priceLock.total)}
                  </span>
                </div>
                <StayVatSummary priceLock={stay.priceLock} dense />
                {showFiatPaidRow && stay.fiatPaid && (
                  <div className="flex justify-between gap-2 text-gray-600">
                    <span>{t('stay_payment_page_breakdown_card_paid')}</span>
                    <span className="tabular-nums shrink-0">
                      −{formatStayMoney(stay.fiatPaid)}
                    </span>
                  </div>
                )}
              </div>
            )}
            <BookingUnitsNote
              numberOfUnits={stay.numberOfUnits}
              listingPrivate={listing?.private}
              adults={stay.adults}
              childCount={stay.children}
              className="text-xs text-gray-600 mb-3"
            />
            {!stay.priceLock && stay.fiatTarget && (
              <div className="flex flex-col gap-1.5 text-xs text-gray-700 mb-3">
                <div className="flex justify-between gap-2 font-medium text-gray-900">
                  <span>{t('stay_create_line_total')}</span>
                  <span className="tabular-nums shrink-0">
                    {formatStayMoney(stay.fiatTarget)}
                  </span>
                </div>
                {showFiatPaidRow && stay.fiatPaid && (
                  <div className="flex justify-between gap-2 text-gray-600">
                    <span>{t('stay_payment_page_breakdown_card_paid')}</span>
                    <span className="tabular-nums shrink-0">
                      −{formatStayMoney(stay.fiatPaid)}
                    </span>
                  </div>
                )}
              </div>
            )}

            <div>
              <div className="flex flex-row items-center justify-between gap-3">
                <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground shrink min-w-0">
                  {t('stay_payment_page_amount_title')}
                </p>
                <p className="text-xl sm:text-2xl font-semibold text-gray-900 tabular-nums text-right shrink-0">
                  {amountLabel}
                </p>
              </div>
              {stay.paymentDelta?.fiat && stay.paymentDelta.fiat.val > 0 && (
                <p className="text-xs text-muted-foreground mt-1.5 leading-snug">
                  {t('stay_payment_page_delta_note')}
                </p>
              )}
            </div>
          </div>
        </BookingSurface>

        {!isHourly && canShowStayTokenCreditPaymentOptions(stay, isMember) && (
          <BookingSurface tone="elevated" padding="lg" as="section">
            <Heading level={2} className="text-lg mb-2">
              {t('stay_payment_page_tokens_credits_title')}
            </Heading>
            {!showTokensStakedSummary && (
              <p className="text-sm text-muted-foreground mb-4">
                {t('stay_payment_page_tokens_credits_intro')}
              </p>
            )}
            {showTokensStakedSummary && (
              <div className="mb-4 flex flex-col gap-2">
                <p className="text-sm text-gray-900">
                  <span className="font-medium text-gray-800">
                    {t('stay_payment_page_tokens_staked_label')}
                  </span>
                  {': '}
                  {formatStayMoney(stay.tokensStaked)}
                </p>
                <Information className="text-sm">
                  {t('stay_payment_page_tokens_staked_success')}
                </Information>
              </div>
            )}
            <StayPaymentTokenCreditControls
              stay={stay}
              onStaySynced={refetchStay}
              setBannerError={setActionError}
            />
          </BookingSurface>
        )}

        <BookingSurface tone="elevated" padding="lg" as="section">
          <Heading level={2} className="text-lg mb-4">
            {t('stay_create_card_title')}
          </Heading>
          <AccountingEntityFootnote
            productSlug="accommodations"
            className="-mt-3 mb-4"
          />
          {canPayWithCrypto && cardPaymentReady && fiatOwed > FIAT_EPSILON ? (
            <PaymentMethodTabs
              active={paymentTab}
              onChange={setPaymentTab}
              className="mb-4"
            />
          ) : null}
          {cardPaymentReady ? (
            <div
              className={
                canPayWithCrypto && paymentTab === 'crypto' ? 'hidden' : ''
              }
            >
              <WalletPayButton
                amount={fiatOwed}
                currency={fiatCur}
                label={listing?.name || t('stay_create_card_title')}
                payerEmail={userEmail}
                isEnabled={
                  !isProcessing && !isFinalising && !isCardWaitingOnStake
                }
                onPaymentMethod={handleWalletPayment}
                onError={setActionError}
              />
              <div className="rounded-xl border border-gray-200 px-4 py-3.5 bg-white">
                <CardElement
                  onChange={(event) => setIsCardComplete(event.complete)}
                  options={{
                    hidePostalCode: true,
                    style: {
                      base: {
                        fontSize: '16px',
                        color: '#111827',
                        fontFamily: 'inherit',
                        '::placeholder': { color: '#9ca3af' },
                      },
                      invalid: { color: '#9f1f42' },
                    },
                  }}
                />
              </div>
              <p className="mt-2 text-xs text-gray-500">
                {t('stay_create_card_disclaimer')}
              </p>
            </div>
          ) : null}
          {canPayWithCrypto && paymentTab === 'crypto' ? (
            <p className="text-sm text-gray-600">
              {t('stay_crypto_tab_intro', {
                token: cryptoStablecoin,
                chain: cryptoChain,
              })}
            </p>
          ) : null}

          {heldCreditsDue > 0 && (
            <Information className="mt-3 text-sm">
              {t('stay_payment_page_held_credits', {
                credits: heldCreditsDue,
              })}
            </Information>
          )}
          {isCardWaitingOnStake && (
            <Information className="mt-3 text-sm">
              {t('stay_payment_page_stake_first')}
            </Information>
          )}

          <div className="empty:hidden">
            {actionError ? (
              <div className="mt-3">
                <ErrorMessage error={actionError} />
              </div>
            ) : null}
          </div>

          <div className="mt-6 flex flex-col gap-3">
            {isFinalising ? (
              <StayPaymentFinalisingNotice
                stayId={stay._id}
                onRefresh={refetchStay}
              />
            ) : fiatOwed > FIAT_EPSILON ? (
              canPayWithCrypto && paymentTab === 'crypto' ? (
                <StayCryptoPaymentSection
                  stay={stay}
                  onStayUpdated={() => void refetchStay()}
                  isEnabled={!isProcessing}
                  buttonVariant="primary"
                />
              ) : cardPaymentReady ? (
                <Button
                  isEnabled={
                    !isProcessing && !isCardWaitingOnStake && isCardComplete
                  }
                  isLoading={isProcessing}
                  onClick={() => void handlePay()}
                  className="min-h-[48px]"
                >
                  {t('stay_payment_page_pay_button')}
                </Button>
              ) : null
            ) : null}
          </div>
        </BookingSurface>
      </div>
    </main>
  );
}

const StayPaymentPage = ({ bookingSettings, generalConfig, error }: Props) => {
  const router = useRouter();
  const t = useTranslations();
  const { user, isAuthenticated } = useAuth();
  const defaultConfig = useConfig();
  const PLATFORM_NAME = resolvePlatformName(generalConfig, defaultConfig);

  const { stayId, isNotFound, isResolving } = useStayRouteId();

  const isBookingEnabled =
    !!bookingSettings && process.env.NEXT_PUBLIC_FEATURE_BOOKING === 'true';

  const [stay, setStay] = useState<Stay | null>(null);
  const [listing, setListing] = useState<Listing | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [pageError, setPageError] = useState<string | null>(null);
  const paymentConfig = useLivePaymentConfig();
  const routed = chargeAccountFromCache(paymentConfig, 'accommodations');
  const cardPaymentReady = isCardPaymentReady(paymentConfig, routed.accountId);
  const stripePromise = useMemo(
    () => createStripePromise(paymentConfig, routed.accountId),
    [paymentConfig, routed.accountId],
  );

  const refetchStay = useCallback(async () => {
    if (!stayId) return null;
    const next = await getStay(stayId);
    setStay(next);
    return next;
  }, [stayId]);

  useEffect(() => {
    if (!router.isReady) return;
    if (!stayId) {
      setStay(null);
      setListing(null);
      setPageError(null);
      setIsLoading(true);
      return;
    }
    let cancelled = false;
    (async () => {
      setIsLoading(true);
      setPageError(null);
      try {
        const next = await getStay(stayId);
        if (cancelled) return;
        setStay(next);
        if (next.listing) {
          try {
            const nextListing = await fetchListing(next.listing);
            if (!cancelled) setListing(nextListing ?? null);
          } catch (err) {
            console.warn('Could not load listing', err);
          }
        }
      } catch (err) {
        if (!cancelled) setPageError(parseMessageFromError(err));
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [router.isReady, stayId]);

  if (error) return <PageError error={error} />;
  if (!isBookingEnabled) return <FeatureNotEnabled feature="booking" />;
  if (isNotFound) return <PageNotFound />;

  const pageTitle = formatPageTitle(
    t('stay_payment_page_meta_title'),
    PLATFORM_NAME,
  );

  const SeoHead = (
    <Head>
      <title>{pageTitle}</title>
      <meta name="robots" content="noindex, nofollow" />
      <meta name="googlebot" content="noindex, nofollow" />
      <meta
        name="description"
        content={t('stay_payment_page_meta_description')}
      />
    </Head>
  );

  if (isResolving || (isAuthenticated && isLoading)) {
    return (
      <>
        {SeoHead}
        <main
          id="main-content"
          className="flex justify-center py-24"
          role="status"
          aria-label={t('stay_create_loading')}
        >
          <Spinner />
        </main>
      </>
    );
  }

  if (!isAuthenticated) {
    return (
      <>
        {SeoHead}
        <main
          id="main-content"
          className="w-full max-w-screen-sm mx-auto p-4 md:p-6 text-center"
        >
          <Heading level={1} className="text-2xl md:text-3xl">
            {t('stay_create_login_required_title')}
          </Heading>
          <p className="mt-3 text-muted-foreground">
            {t('stay_create_login_required_description')}
          </p>
          <Button
            className="mt-6 min-h-[44px]"
            isFullWidth={false}
            onClick={() => router.push('/login')}
          >
            {t('login_title')}
          </Button>
        </main>
      </>
    );
  }

  if (pageError || !stay) {
    return (
      <>
        {SeoHead}
        <main className="w-full max-w-screen-sm mx-auto p-4 md:p-6">
          <ErrorMessage error={pageError || t('stay_create_not_found')} />
          <Button
            className="mt-4 min-h-[44px]"
            isFullWidth={false}
            onClick={() => router.push('/stay')}
          >
            {t('stay_create_back_to_search')}
          </Button>
        </main>
      </>
    );
  }

  return (
    <>
      {SeoHead}
      <Elements key={routed.accountId || 'default'} stripe={stripePromise}>
        <StayPaymentInner
          stay={stay}
          listing={listing}
          refetchStay={refetchStay}
          userEmail={user?.email || ''}
          userName={user?.screenname || ''}
          cardPaymentReady={cardPaymentReady}
        />
      </Elements>
    </>
  );
};

StayPaymentPage.getInitialProps = async (context: NextPageContext) => {
  try {
    const bookingSettings = config.booking as BookingSettings;
    const generalConfig = (config.general || null) as GeneralConfig | null;
    return { bookingSettings, generalConfig };
  } catch (err) {
    return {
      error: parseMessageFromError(err),
      bookingSettings: null,
      generalConfig: null,
    };
  }
};

export default StayPaymentPage;
