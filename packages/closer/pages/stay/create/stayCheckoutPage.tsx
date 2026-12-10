import Head from 'next/head';
import { useRouter } from 'next/router';

import {
  Dispatch,
  SetStateAction,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';

import {
  CardElement,
  Elements,
  useElements,
  useStripe,
} from '@stripe/react-stripe-js';

import AccountingEntityFootnote from '../../../components/AccountingEntityFootnote';
import BookingBackButton from '../../../components/BookingBackButton';
import Conditions from '../../../components/Conditions';
import FeatureNotEnabled from '../../../components/FeatureNotEnabled';
import FriendsBookingBlock from '../../../components/FriendsBookingBlock';
import Modal from '../../../components/Modal';
import PageError from '../../../components/PageError';
import {
  type PaymentMethodTab,
  PaymentMethodTabs,
} from '../../../components/PaymentMethodTabs';
import StayVatSummary from '../../../components/StayVatSummary';
import Switch from '../../../components/Switch';
import TicketOptions from '../../../components/TicketOptions';
import WalletPayButton, {
  WalletPayComplete,
} from '../../../components/WalletPayButton';
import BookingSurface from '../../../components/booking/bookingSurface';
import BookingUnitsNote from '../../../components/booking/bookingUnitsNote';
import { StayAccommodationDiscountSummary } from '../../../components/booking/stayAccommodationDiscountSummary';
import { StayCryptoPaymentSection } from '../../../components/booking/stayCryptoPaymentSection';
import StayPaymentFinalisingNotice from '../../../components/booking/stayPaymentFinalisingNotice';
import { StayQuoteFiatDiscountPreview } from '../../../components/booking/stayQuoteFiatDiscountPreview';
import { StayTokenStakeAmountSummary } from '../../../components/booking/stayTokenStakeAmountSummary';
import { StayTokenStakeBatchProgress } from '../../../components/booking/stayTokenStakeBatchProgress';
import StayTokenStakeConflictNotice from '../../../components/booking/stayTokenStakeConflictNotice';
import { ErrorMessage, Information } from '../../../components/ui';
import Button from '../../../components/ui/Button';
import Checkbox from '../../../components/ui/Checkbox';
import Heading from '../../../components/ui/Heading';
import Select from '../../../components/ui/Select/Dropdown';
import Spinner from '../../../components/ui/Spinner';
import { Textarea } from '../../../components/ui/textarea';

import dayjs from 'dayjs';
import dayOfYear from 'dayjs/plugin/dayOfYear';
import { utils } from 'ethers';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { NextPageContext } from 'next';
import { useTranslations } from 'next-intl';

import config from '../../../configCached';
import { MIN_CELO_FOR_GAS } from '../../../constants';
import { SHARED_ACCOMMODATION_PREFERENCES } from '../../../constants/shared.constants';
import { useAuth } from '../../../contexts/auth';
import { usePlatform } from '../../../contexts/platform';
import { WalletDispatch, WalletState } from '../../../contexts/wallet';
import { useBookingSmartContract } from '../../../hooks/useBookingSmartContract';
import { useConfig } from '../../../hooks/useConfig';
import { useLivePaymentConfig } from '../../../hooks/useLivePaymentConfig';
import { useStakeConflict } from '../../../hooks/useStakeConflict';
import { useStayCreditsEligibility } from '../../../hooks/useStayCreditsEligibility';
import { useTokenAmountFormatter } from '../../../hooks/useTokenAmountFormatter';
import {
  BookingSettings,
  GeneralConfig,
  VolunteerConfig,
} from '../../../types/api';
import { Listing } from '../../../types/booking';
import { Event, TicketOption } from '../../../types/event';
import { FoodOption } from '../../../types/food';
import { Stay, StayTokenStakePlan } from '../../../types/stay';
import {
  getBlockchainNetworkName,
  getStablecoinSymbol,
} from '../../../utils/blockchainNetwork';
import {
  FoodBookingContext,
  getBookingPaymentCheckoutPath,
  getDefaultSelectedFoodOptionId,
  getFoodOption,
  getFoodOptionsForBookingContext,
  getPropertyLocalDateTime,
  isHourlyListing,
  userCanCreateTeamBooking,
} from '../../../utils/booking.helpers';
import { normalizeIsFriendsBooking } from '../../../utils/bookingUtils';
import { cdn } from '../../../utils/cdn';
import { parseMessageFromError } from '../../../utils/common';
import { getDietOptions, toSingleDiet } from '../../../utils/dietOptions';
import { normalizeDiscountCode } from '../../../utils/discountCode';
import { fetchEvent } from '../../../utils/events';
import {
  isFeatureEnabled,
  isFeatureEnvEnabled,
} from '../../../utils/featureRegistry';
import { fetchFoodOptions } from '../../../utils/food';
import { priceFormat } from '../../../utils/helpers';
import { fetchListing } from '../../../utils/listings';
import { linkedMetricFields, logMetric } from '../../../utils/metrics';
import {
  formatPageTitle,
  resolvePlatformName,
} from '../../../utils/platformName';
import { patchUserAndSyncAuthStore } from '../../../utils/platformUserSync';
import {
  formatStakeBookingErrorForUi,
  isExistingStakeConflictError,
} from '../../../utils/stakeBookingError.helpers';
import { stayRequiresFullCheckoutFlow } from '../../../utils/stayPaymentRouting.helpers';
import { buildStayCreateHrefFromStay } from '../../../utils/stayRouting.helpers';
import { checkoutStayWithStripe } from '../../../utils/stayStripeCheckout';
import {
  clearPendingStayTokenStake,
  readPendingStayTokenStake,
} from '../../../utils/stayTokenStakePendingStorage';
import { stakeStayTokenPlan } from '../../../utils/stayTokenStakeRunner';
import {
  type SendStayToFriendsResult,
  applyOptimisticTeamBookingToStay,
  buildStayTokenStakePlan,
  canAugmentTokenOrCreditsPayment,
  canChangeStayPaymentMethod,
  canShowStayTokenCreditPaymentOptions,
  claimStayAsFriend,
  computeCreditsOwed,
  computeFiatOwed,
  computeTokensOwed,
  fetchEventAvailability,
  formatStakeNights,
  formatStayMoney,
  getStay,
  getStayAccommodationTokenTotal,
  inferPaymentChoiceFromStay,
  isStayAwaitingHostApproval,
  isStayAwaitingPayment,
  isStayCheckoutDraft,
  isStayPaid,
  isStayTerminal,
  isVolunteerStay,
  sendStayToFriends,
  setStayPaymentMethod,
  stakeStayTokens,
  stayUsesTokenAccommodation,
  submitStay,
  tokenBalanceToRequestedWei,
  updateStayOptions,
} from '../../../utils/stays.api';
import { chargeAccountFromCache } from '../../../utils/stripeAccounts';
import {
  createStripePromise,
  isCardPaymentReady,
} from '../../../utils/stripeConnect.helpers';
import { getStayEventTicketDiscount } from '../../../utils/tickets.helpers';
import { resendEmailVerification } from '../../../utils/user';

dayjs.extend(dayOfYear);

const formatModalTwoDecimals = (value: number) =>
  Number.isFinite(value) ? value.toFixed(2) : '0.00';

const readQueryParam = (value: string | string[] | undefined) =>
  Array.isArray(value) ? value[0] : value;

const StayCheckoutFoodPhotoPreview = ({
  option,
  photoSlideByOptionId,
  setPhotoSlideByOptionId,
  cdnUrl,
}: {
  option: FoodOption;
  photoSlideByOptionId: Record<string, number>;
  setPhotoSlideByOptionId: Dispatch<SetStateAction<Record<string, number>>>;
  cdnUrl: string | undefined;
}) => {
  const photos = option.photos ?? [];
  const currentPhotoIndex = photoSlideByOptionId[option._id] ?? 0;
  const setCurrentPhotoIndex = (next: number) => {
    setPhotoSlideByOptionId((prev) => ({ ...prev, [option._id]: next }));
  };
  const base = cdnUrl ?? '';
  return (
    <div className="w-24 h-24 shrink-0 rounded-lg overflow-hidden bg-neutral-dark/10 relative">
      <img
        src={`${base}${photos[currentPhotoIndex]}-post-md.jpg`}
        alt=""
        className="w-full h-full object-cover"
      />
      {photos.length > 1 && (
        <>
          <button
            type="button"
            className="absolute left-0 top-1/2 -translate-y-1/2 p-0.5 bg-white/80 rounded-r text-neutral-dark hover:bg-white"
            onClick={(e) => {
              e.preventDefault();
              setCurrentPhotoIndex(
                currentPhotoIndex === 0
                  ? photos.length - 1
                  : currentPhotoIndex - 1,
              );
            }}
          >
            <ChevronLeft className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            className="absolute right-0 top-1/2 -translate-y-1/2 p-0.5 bg-white/80 rounded-l text-neutral-dark hover:bg-white"
            onClick={(e) => {
              e.preventDefault();
              setCurrentPhotoIndex(
                currentPhotoIndex >= photos.length - 1
                  ? 0
                  : currentPhotoIndex + 1,
              );
            }}
          >
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
          <span className="absolute bottom-0.5 right-0.5 bg-white/80 text-[10px] px-1 rounded">
            {currentPhotoIndex + 1}/{photos.length}
          </span>
        </>
      )}
    </div>
  );
};

interface Props {
  bookingSettings: BookingSettings | null;
  generalConfig: GeneralConfig | null;
  volunteerConfig: VolunteerConfig | null;
  foodOptions: FoodOption[] | null;
  error?: string;
}

const StayCheckoutPage = ({
  bookingSettings,
  generalConfig,
  volunteerConfig,
  foodOptions,
  error,
}: Props) => {
  const router = useRouter();
  const t = useTranslations();
  const { user, isAuthenticated, refetchUser } = useAuth();
  const defaultConfig = useConfig();
  const PLATFORM_NAME = resolvePlatformName(generalConfig, defaultConfig);

  const idParam = router.query.slug ?? router.query.id;
  const stayId = typeof idParam === 'string' ? idParam : idParam?.[0];
  // Invite emails link here as /stay/create/<stayId>?isFriend=true.
  const isFriend = normalizeIsFriendsBooking(router.query.isFriend);

  const isBookingEnabled = isFeatureEnabled('booking', {
    booking: bookingSettings,
  });

  const [stay, setStay] = useState<Stay | null>(null);
  const [listing, setListing] = useState<Listing | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [pageError, setPageError] = useState<string | null>(null);
  const [friendClaim, setFriendClaim] = useState<
    'denied' | 'unverified' | null
  >(null);
  const [verifyMail, setVerifyMail] = useState<'sending' | 'sent' | null>(null);
  const [verifyMailError, setVerifyMailError] = useState<string | null>(null);
  const [claimAttempt, setClaimAttempt] = useState(0);
  const wasEmailVerified = useRef(user?.email_verified);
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
    if (!router.isReady || !stayId) return;
    let cancelled = false;
    (async () => {
      setIsLoading(true);
      setPageError(null);
      setFriendClaim(null);
      try {
        let next: Stay;
        if (isFriend) {
          // Read first: the stay is only readable once the caller is in
          // managedBy, so a 401 here just means they have not claimed yet.
          // Claiming is idempotent, so a second visit is harmless.
          const existing = await getStay(stayId).catch(() => null);
          if (existing) {
            next = existing;
          } else {
            try {
              await claimStayAsFriend(stayId);
            } catch (err) {
              const status = (err as { response?: { status?: number } })
                .response?.status;
              // 412: email not confirmed yet; 403: not on the invite list.
              if (status !== 412 && status !== 403) throw err;
              if (!cancelled) {
                setFriendClaim(status === 412 ? 'unverified' : 'denied');
              }
              return;
            }
            next = await getStay(stayId);
          }
        } else {
          next = await getStay(stayId);
        }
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
  }, [router.isReady, stayId, isFriend, claimAttempt]);

  // Only the moment the session turns confirmed, so a still-refused claim cannot loop.
  useEffect(() => {
    const turnedVerified = !!user?.email_verified && !wasEmailVerified.current;
    wasEmailVerified.current = user?.email_verified;
    if (turnedVerified && friendClaim === 'unverified') {
      setClaimAttempt((n) => n + 1);
    }
  }, [user?.email_verified, friendClaim]);

  const handleResendVerifyMail = async () => {
    if (!stayId) return;
    setVerifyMail('sending');
    setVerifyMailError(null);
    try {
      await resendEmailVerification(`/stay/create/${stayId}?isFriend=true`);
      setVerifyMail('sent');
    } catch (err) {
      setVerifyMail(null);
      const message = parseMessageFromError(err);
      if (message === 'Your email is already verified.') {
        await refetchUser();
        setClaimAttempt((n) => n + 1);
        return;
      }
      setVerifyMailError(message);
    }
  };

  if (error) return <PageError error={error} />;
  if (!isBookingEnabled) return <FeatureNotEnabled feature="booking" />;

  const pageTitle = formatPageTitle(
    t('stay_create_checkout_meta_title'),
    PLATFORM_NAME,
  );

  const SeoHead = (
    <Head>
      <title>{pageTitle}</title>
      <meta name="robots" content="noindex, nofollow" />
      <meta name="googlebot" content="noindex, nofollow" />
      <meta
        name="description"
        content={t('stay_create_checkout_meta_description')}
      />
    </Head>
  );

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
          <p className="mt-3 mb-6 text-muted-foreground">
            {t('stay_create_login_required_description')}
          </p>
          <Button
            onClick={() =>
              router.push(`/login?back=${encodeURIComponent(router.asPath)}`)
            }
            isFullWidth={false}
            className="min-h-[44px]"
          >
            {t('login_title')}
          </Button>
        </main>
      </>
    );
  }

  if (isLoading) {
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
          <span className="sr-only">{t('stay_create_loading')}</span>
        </main>
      </>
    );
  }

  if (friendClaim === 'unverified') {
    return (
      <>
        {SeoHead}
        <main
          id="main-content"
          className="w-full max-w-screen-sm mx-auto p-4 md:p-6 text-center"
        >
          <Heading level={1} className="text-2xl md:text-3xl">
            {t('stay_friend_claim_verify_title')}
          </Heading>
          <p className="mt-3 mb-6 text-muted-foreground">
            {t('stay_friend_claim_verify_description')}
          </p>
          {verifyMail === 'sent' ? (
            <p role="status">{t('stay_friend_claim_verify_sent')}</p>
          ) : (
            <Button
              onClick={() => void handleResendVerifyMail()}
              isLoading={verifyMail === 'sending'}
              isEnabled={verifyMail !== 'sending'}
              isFullWidth={false}
              className="min-h-[44px]"
            >
              {t('stay_friend_claim_verify_resend')}
            </Button>
          )}
          {verifyMailError && (
            <div className="mt-4">
              <ErrorMessage error={verifyMailError} />
            </div>
          )}
        </main>
      </>
    );
  }

  if (friendClaim === 'denied') {
    return (
      <>
        {SeoHead}
        <main
          id="main-content"
          className="w-full max-w-screen-sm mx-auto p-4 md:p-6 text-center"
        >
          <Heading level={1} className="text-2xl md:text-3xl">
            {t('stay_friend_claim_not_invited_title')}
          </Heading>
          <p className="mt-3 mb-6 text-muted-foreground">
            {t('stay_friend_claim_not_invited_description')}
          </p>
          <Button
            onClick={() => router.push('/login')}
            isFullWidth={false}
            className="min-h-[44px]"
          >
            {t('stay_friend_claim_switch_account')}
          </Button>
        </main>
      </>
    );
  }

  if (pageError || !stay) {
    return (
      <>
        {SeoHead}
        <main
          id="main-content"
          className="w-full max-w-screen-sm mx-auto p-4 md:p-6"
        >
          <ErrorMessage error={pageError || t('stay_create_not_found')} />
          <Button
            onClick={() => router.push('/stay/create')}
            isFullWidth={false}
            className="mt-4 min-h-[44px]"
          >
            {t('stay_create_back_to_search')}
          </Button>
        </main>
      </>
    );
  }

  if (isStayTerminal(stay)) {
    return (
      <>
        {SeoHead}
        <main
          id="main-content"
          className="w-full max-w-screen-sm mx-auto p-4 md:p-6"
        >
          <Heading level={1} className="text-2xl md:text-3xl">
            {t(`stay_status_${stay.status}_title`)}
          </Heading>
          <p className="mt-3 text-muted-foreground">
            {t(`stay_status_${stay.status}_description`)}
          </p>
        </main>
      </>
    );
  }

  return (
    <>
      {SeoHead}
      <Elements key={routed.accountId || 'default'} stripe={stripePromise}>
        <StayCheckoutContent
          stay={stay}
          listing={listing}
          userEmail={user?.email || ''}
          userName={user?.screenname || ''}
          refetchStay={refetchStay}
          bookingSettings={bookingSettings}
          volunteerConfig={volunteerConfig}
          foodOptions={foodOptions ?? []}
          isFriend={isFriend}
          cardPaymentReady={cardPaymentReady}
        />
      </Elements>
    </>
  );
};

interface ContentProps {
  stay: Stay;
  listing: Listing | null;
  userEmail: string;
  userName: string;
  refetchStay: () => Promise<Stay | null>;
  bookingSettings: BookingSettings | null;
  volunteerConfig: VolunteerConfig | null;
  foodOptions: FoodOption[];
  /** Claimed friend paying someone else's stay: they may pay, but not edit,
   * cancel, change options, or token-stake. */
  isFriend: boolean;
  cardPaymentReady: boolean;
}

const StayCheckoutContent = ({
  stay,
  listing,
  userEmail,
  userName,
  refetchStay,
  bookingSettings,
  foodOptions,
  isFriend,
  cardPaymentReady,
}: ContentProps) => {
  const router = useRouter();
  const t = useTranslations();
  const formatTokenAmount = useTokenAmountFormatter();
  const stripe = useStripe();
  const elements = useElements();
  const {
    isWalletConnected,
    isWalletReady,
    account,
    library,
    balanceAvailable: tokenBalanceAvailable,
    balanceCeloAvailable,
    balanceNativeAvailable,
  } = useContext(WalletState);
  const { connectWallet } = useContext(WalletDispatch);
  const {
    BLOCKCHAIN_DAO_TOKEN,
    BLOCKCHAIN_EXPLORER_URL,
    VISITORS_GUIDE,
    APP_NAME,
    TIME_ZONE,
  } = useConfig() || {};
  // The crypto rail settles on whichever chain this build is pointed at, so the
  // copy names it rather than assuming mainnet.
  const cryptoChain = getBlockchainNetworkName();
  const cryptoStablecoin = getStablecoinSymbol();
  const { user: authUser, refetchUser, setUser } = useAuth();
  const { platform }: any = usePlatform();

  const canCreateTeamBooking = userCanCreateTeamBooking(authUser?.roles);

  const [currentStay, setCurrentStay] = useState<Stay>(stay);
  const { creditsBalance, canApplyCreditsAtStart } =
    useStayCreditsEligibility(currentStay);
  const [hasAcceptedTerms, setHasAcceptedTerms] = useState(false);
  const [isSavingOptions, setIsSavingOptions] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [isFinalising, setIsFinalising] = useState(false);
  const [isCardComplete, setIsCardComplete] = useState(false);
  const [isInvitingFriends, setIsInvitingFriends] = useState(false);
  const [friendsInvite, setFriendsInvite] =
    useState<SendStayToFriendsResult | null>(null);
  const [isStakeModalOpen, setIsStakeModalOpen] = useState(false);
  const [isVerifyingStake, setIsVerifyingStake] = useState(false);
  const [stakeModalError, setStakeModalError] = useState<string | null>(null);
  const { hasStakeConflict, clearStakeConflict, catchStakeConflict } =
    useStakeConflict();
  const [tokenStakeSuccessNotice, setTokenStakeSuccessNotice] = useState<
    string | null
  >(null);
  const [skippedStakeNightsNotice, setSkippedStakeNightsNotice] = useState<
    string | null
  >(null);
  const [modalNativeCeloBalance, setModalNativeCeloBalance] = useState<
    number | null
  >(null);
  const [stakePlan, setStakePlan] = useState<StayTokenStakePlan | null>(null);
  const [actionError, setActionErrorState] = useState<string | null>(null);
  // Apple Pay has to know whether the payment failed before React re-renders,
  // so the message is mirrored where it can be read straight after the await.
  const actionErrorRef = useRef<string | null>(null);
  const setActionError = useCallback((message: string | null) => {
    actionErrorRef.current = message;
    setActionErrorState(message);
  }, []);
  const [isCreditsModalOpen, setIsCreditsModalOpen] = useState(false);
  const [creditsModalError, setCreditsModalError] = useState<string | null>(
    null,
  );
  const [isApplyingCredits, setIsApplyingCredits] = useState(false);
  const [isRevertingTokenPayment, setIsRevertingTokenPayment] = useState(false);
  const [isPreparingTokenStake, setIsPreparingTokenStake] = useState(false);
  const [paymentTab, setPaymentTab] = useState<PaymentMethodTab>('card');
  const [preferencesError, setPreferencesError] = useState<string | null>(null);
  const [isSavingPreferences, setIsSavingPreferences] = useState(false);
  const [isSavingStayMessage, setIsSavingStayMessage] = useState(false);
  const [userPreferences, setUserPreferences] = useState<{
    diet: string;
    sharedAccomodation: string;
  }>({ diet: '', sharedAccomodation: '' });
  const [stayMessage, setStayMessage] = useState(stay.message || '');
  const [stayEvent, setStayEvent] = useState<Event | null>(null);
  const [eventTicketOptions, setEventTicketOptions] = useState<TicketOption[]>(
    [],
  );
  const [selectedTicketOption, setSelectedTicketOption] =
    useState<TicketOption | null>(null);
  const [eventDiscountCode, setEventDiscountCode] = useState('');
  const [isLoadingEventTickets, setIsLoadingEventTickets] = useState(false);
  const [foodPhotoSlideByOptionId, setFoodPhotoSlideByOptionId] = useState<
    Record<string, number>
  >({});

  const draftFoodDefaultAppliedRef = useRef<string | null>(null);
  const preTeamPriceLockRef = useRef<Stay['priceLock'] | null>(null);
  const [isSavingTeamBooking, setIsSavingTeamBooking] = useState(false);

  useEffect(() => {
    draftFoodDefaultAppliedRef.current = null;
    preTeamPriceLockRef.current = null;
  }, [stay._id]);

  useEffect(() => {
    draftFoodDefaultAppliedRef.current = null;
  }, [currentStay.isTeamBooking]);

  useEffect(() => {
    setCurrentStay(stay);
  }, [stay._id]);

  useEffect(() => {
    setTokenStakeSuccessNotice(null);
    setSkippedStakeNightsNotice(null);
  }, [stay._id]);

  useEffect(() => {
    if (!authUser?.preferences) return;
    setUserPreferences({
      diet: toSingleDiet(authUser.preferences.diet),
      sharedAccomodation: authUser.preferences.sharedAccomodation || '',
    });
  }, [authUser?._id, authUser?.preferences]);

  useEffect(() => {
    setStayMessage(currentStay.message || '');
  }, [currentStay._id, currentStay.message]);

  useEffect(() => {
    const eventId = currentStay.eventId;
    if (!eventId) {
      setStayEvent(null);
      setEventTicketOptions([]);
      setSelectedTicketOption(null);
      return;
    }
    let cancelled = false;
    (async () => {
      setIsLoadingEventTickets(true);
      try {
        const [eventRes, availabilityRes] = await Promise.all([
          fetchEvent(eventId),
          fetchEventAvailability(eventId).catch(() => null),
        ]);
        if (cancelled) return;
        const event = eventRes ?? null;
        setStayEvent(event);
        const rawOptions: TicketOption[] =
          availabilityRes?.ticketOptions || event?.ticketOptions || [];
        // A stay that holds a listing is an overnight stay, so a day ticket
        // would not match it. A stay without one buys event access only and
        // can carry either kind — a day ticket, or a full ticket for a guest
        // whose own booking already covers the nights.
        const relevant = rawOptions.filter(
          (option) =>
            option.available > 0 &&
            (currentStay.listing ? !option.isDayTicket : true),
        );
        setEventTicketOptions(relevant);
        const savedName = currentStay.ticketOption?.name;
        const matched = savedName
          ? relevant.find((option) => option.name === savedName) || null
          : null;
        setSelectedTicketOption((prev) => {
          if (matched) return matched;
          if (prev && relevant.some((option) => option.name === prev.name)) {
            return prev;
          }
          return null;
        });
      } catch {
        if (!cancelled) {
          setStayEvent(null);
          setEventTicketOptions([]);
          setSelectedTicketOption(null);
        }
      } finally {
        if (!cancelled) setIsLoadingEventTickets(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [currentStay.eventId, currentStay.listing]);

  useEffect(() => {
    if (isStayPaid(currentStay)) {
      router.replace(`/stay/${currentStay._id}/confirmation`);
    }
  }, [currentStay.status, currentStay._id, router]);

  const stayMetricFields = useMemo(
    () => linkedMetricFields('Stay', currentStay?._id),
    [currentStay?._id],
  );

  const stayCheckoutViewMetricRef = useRef<string | null>(null);
  useEffect(() => {
    if (!currentStay?._id) return;
    const idKey = String(currentStay._id);
    if (stayCheckoutViewMetricRef.current === idKey) return;
    stayCheckoutViewMetricRef.current = idKey;
    const pt =
      Math.round(
        Number(currentStay.duration ?? currentStay.adults ?? 0) || 0,
      ) || 1;
    void logMetric({
      event: 'stay-checkout-view',
      category: 'co-housing',
      value: 'view',
      point: pt,
      ...stayMetricFields,
    });
  }, [currentStay._id, currentStay.duration, currentStay.adults]);

  useEffect(() => {
    if (
      !isStayAwaitingHostApproval(currentStay) &&
      !isStayCheckoutDraft(currentStay)
    ) {
      return;
    }
    setIsCreditsModalOpen(false);
    setIsStakeModalOpen(false);
    setStakeModalError(null);
    setStakePlan(null);
  }, [currentStay.status]);

  const priceLock = currentStay.priceLock;
  const isMember = Boolean(authUser?.roles?.includes('member'));
  const isVolunteerApplication = isVolunteerStay(currentStay);
  /*
   * A volunteer season's stay carries a team price lock whose `appliedTokens`
   * is the listing's full token rate — informational only. What is owed is
   * `tokensTarget` / `fiatTarget`, so the price-lock "applied" rows would read
   * as a discount on a room nobody is paying for, off a figure nobody staked.
   */
  const isResidencyStay = Boolean(currentStay.residencyAgreementId);
  const isHourly = Boolean(listing && isHourlyListing(listing));
  // Token staking and credits belong to the stay owner, not the paying friend;
  // an hourly stay is paid in money only.
  const showTokenCreditPaymentOptions =
    !isFriend &&
    !isHourly &&
    canShowStayTokenCreditPaymentOptions(currentStay, isMember);
  const isFree =
    !priceLock ||
    (priceLock.total.val === 0 &&
      (currentStay.creditsTarget?.val || 0) === 0 &&
      (currentStay.tokensTarget?.val || 0) === 0);

  const tokenAccommodationVal = getStayAccommodationTokenTotal(currentStay);

  const fiatOwed = computeFiatOwed(currentStay);
  const showStripeCardInput = isMember && fiatOwed > 0 && cardPaymentReady;
  const tokensOwed = computeTokensOwed(currentStay);

  const accommodationTokenStakePreview = useMemo(
    () => buildStayTokenStakePlan(currentStay, computeTokensOwed(currentStay)),
    [currentStay],
  );

  const canChangePaymentMethod = canChangeStayPaymentMethod(currentStay);
  const canAugmentTokenOrCredits = canAugmentTokenOrCreditsPayment(currentStay);
  const canUseTokenCreditUiActions =
    canChangePaymentMethod || canAugmentTokenOrCredits;

  const paymentChoice = useMemo(
    () => inferPaymentChoiceFromStay(currentStay, tokenAccommodationVal),
    [currentStay, tokenAccommodationVal],
  );
  const stayUsesTokens = stayUsesTokenAccommodation(currentStay);

  const checkoutRouteTarget = useMemo(
    () =>
      getBookingPaymentCheckoutPath({
        bookingId: currentStay._id,
        status: currentStay.status,
        paymentDelta: currentStay.paymentDelta,
        useTokens:
          paymentChoice === 'partial-tokens' || paymentChoice === 'full-tokens',
        fiatOwed: computeFiatOwed(currentStay),
        tokensOwed: computeTokensOwed(currentStay),
        creditsOwed: computeCreditsOwed(currentStay),
      }),
    [
      currentStay._id,
      currentStay.status,
      currentStay.paymentDelta,
      currentStay,
      paymentChoice,
    ],
  );

  const paymentPageUrl = `/stay/${currentStay._id}/payment`;

  const useCardPaymentPrimaryCta = useMemo(() => {
    if (
      isStayCheckoutDraft(currentStay) ||
      isStayAwaitingHostApproval(currentStay)
    ) {
      return false;
    }
    return checkoutRouteTarget === paymentPageUrl;
  }, [checkoutRouteTarget, paymentPageUrl, currentStay.status]);

  const showCreditsTokensGuideCta = useMemo(() => {
    if (
      isStayCheckoutDraft(currentStay) ||
      isStayAwaitingHostApproval(currentStay)
    ) {
      return false;
    }
    return stayRequiresFullCheckoutFlow(currentStay, currentStay.paymentDelta);
  }, [currentStay]);

  const hasAlternativeAccommodationPayment = paymentChoice !== 'fiat';
  const isAwaitingStayPayment = isStayAwaitingPayment(currentStay);
  const showFullTokenCreditControls =
    !hasAlternativeAccommodationPayment || isAwaitingStayPayment;

  const accommodationPriceDetail = useMemo(() => {
    const lock = currentStay.priceLock;
    if (!lock) return null;
    const net = lock.lines.accommodation;
    const gross = lock.lines.accommodationGross ?? lock.lines.accommodation;
    const showGrossStrikeThrough = gross.val > net.val;
    return {
      gross,
      net,
      showBenefitCaption:
        showTokenCreditPaymentOptions &&
        hasAlternativeAccommodationPayment &&
        (lock.appliedCredits.val > 0 || lock.appliedTokens.val > 0),
      showGrossStrikeThrough,
    };
  }, [
    currentStay.priceLock,
    hasAlternativeAccommodationPayment,
    showTokenCreditPaymentOptions,
  ]);

  const cancellationPolicyForConditions = useMemo(() => {
    if (!bookingSettings) return null;
    return {
      lastday: bookingSettings.cancellationPolicyLastday,
      lastweek: bookingSettings.cancellationPolicyLastweek,
      lastmonth: bookingSettings.cancellationPolicyLastmonth,
      default: bookingSettings.cancellationPolicyDefault,
    };
  }, [bookingSettings]);

  const dietOptions = useMemo(() => getDietOptions(), []);

  const stayEventId = currentStay.eventId;
  const queryTicketName = readQueryParam(router.query.ticketOption);
  const queryDiscountCode = normalizeDiscountCode(
    readQueryParam(router.query.discountCode) || '',
  );
  /**
   * A ticket named in the URL is only worth trusting while it could still be
   * bought — a sold out or renamed option has to fall back to the picker rather
   * than leave the guest with a ticket that no longer exists.
   */
  const isQueryTicketUsable =
    Boolean(queryTicketName) &&
    (isLoadingEventTickets ||
      eventTicketOptions.some((option) => option.name === queryTicketName));
  /** Chosen in the event page ticket modal, and carried here on the stay or,
   * for a stay created before the ticket could be written to it, in the URL. */
  const preChosenTicketName =
    currentStay.ticketOption?.name ||
    (isQueryTicketUsable ? queryTicketName : undefined);
  // Re-asking for a ticket the guest already picked is the same interaction
  // twice, so the picker only appears when nothing is on the stay yet.
  const showEventTicketSelection =
    !isFriend &&
    Boolean(stayEventId) &&
    Boolean(stayEvent?.paid) &&
    !preChosenTicketName;
  const hasValidEventTicket =
    !stayEvent?.paid ||
    Boolean(selectedTicketOption?.name || preChosenTicketName);
  const appliedEventDiscountCode =
    normalizeDiscountCode(currentStay.eventDiscount) ||
    normalizeDiscountCode(eventDiscountCode) ||
    queryDiscountCode ||
    null;
  const eventPriceDetail = useMemo(
    () =>
      getStayEventTicketDiscount({
        eventLine: currentStay.priceLock?.lines.event,
        ticketName: currentStay.ticketOption?.name || preChosenTicketName,
        ticketOptions: eventTicketOptions,
        discountCode: appliedEventDiscountCode,
      }),
    [
      currentStay.priceLock,
      currentStay.ticketOption?.name,
      preChosenTicketName,
      eventTicketOptions,
      appliedEventDiscountCode,
    ],
  );
  const eventFoodOptionSet = Boolean(
    stayEvent?.foodOption === 'food_package'
      ? stayEvent?.foodOptionId
      : stayEvent?.foodOptionId && stayEvent?.foodOptionId !== 'no_food',
  );
  const isFoodAvailable =
    stayEvent?.foodOption !== undefined
      ? stayEvent.foodOption !== 'no_food'
      : stayEvent?.foodOptionId !== 'no_food';

  const foodBookingContext: FoodBookingContext = useMemo(() => {
    return stayEventId && stayEvent?.foodOption === 'default'
      ? 'guests'
      : stayEventId
        ? 'events'
        : currentStay.volunteerInfo?.bookingType === 'volunteer' ||
            currentStay.volunteerInfo?.bookingType === 'residence'
          ? 'volunteer'
          : currentStay.isTeamBooking
            ? 'team'
            : 'guests';
  }, [
    stayEventId,
    stayEvent?.foodOption,
    currentStay.volunteerInfo?.bookingType,
    currentStay.isTeamBooking,
  ]);

  const selectableFoodOptions = useMemo(
    () => getFoodOptionsForBookingContext(foodOptions, foodBookingContext),
    [foodOptions, foodBookingContext],
  );

  const isGuestSelectMode =
    isFoodAvailable &&
    Boolean(stayEventId && stayEvent?.foodOption === 'default') &&
    selectableFoodOptions.length > 0;

  const fixedFoodOption = useMemo(
    () =>
      getFoodOption({
        eventId: stayEventId,
        event: stayEvent || undefined,
        foodOptions,
      }),
    [stayEventId, stayEvent, foodOptions],
  );

  const defaultSelectableId = useMemo(
    () => getDefaultSelectedFoodOptionId(selectableFoodOptions),
    [selectableFoodOptions],
  );

  const defaultFoodIdForDraftAutoSelect = useMemo(() => {
    const pool =
      selectableFoodOptions.length > 0 ? selectableFoodOptions : foodOptions;
    return getDefaultSelectedFoodOptionId(pool);
  }, [selectableFoodOptions, foodOptions]);

  const staySelectedFoodId =
    currentStay.foodOptionId &&
    selectableFoodOptions.some((o) => o._id === currentStay.foodOptionId)
      ? currentStay.foodOptionId
      : null;

  const resolvedGuestFoodId = isGuestSelectMode
    ? currentStay.foodOption === 'food_package'
      ? (staySelectedFoodId ?? defaultSelectableId)
      : null
    : null;

  const selectedFoodOption =
    isGuestSelectMode && resolvedGuestFoodId
      ? selectableFoodOptions.find((o) => o._id === resolvedGuestFoodId)
      : null;

  const activeFoodOption = isGuestSelectMode
    ? (selectedFoodOption ?? fixedFoodOption)
    : getFoodOption({
        eventId: stayEventId,
        event: stayEvent || undefined,
        foodOptions:
          selectableFoodOptions.length > 0
            ? selectableFoodOptions
            : foodOptions,
      });

  const foodPricePerNight =
    currentStay.volunteerInfo?.bookingType === 'residence'
      ? 0
      : activeFoodOption?.price;

  const durationNights = currentStay.duration || 0;

  const stayBookingGuestCount =
    (currentStay.adults ?? 0) +
    (currentStay.children ?? 0) +
    (currentStay.infants ?? 0);

  const foodTotalForStay =
    (foodPricePerNight ?? 0) * (currentStay.adults ?? 0) * durationNights;

  const shouldSkipFood = Boolean(
    stayEventId && stayEvent?.foodOption === 'no_food',
  );

  const isFoodOptional = listing?.category === 'van';

  const showFoodSection =
    !isFriend &&
    !isHourly &&
    !!bookingSettings?.foodOptionEnabled &&
    !shouldSkipFood;

  const isWeb3Enabled = isFeatureEnvEnabled('web3Booking');
  const showPaymentTabs = showStripeCardInput && isWeb3Enabled;
  const showCryptoPayCta =
    (showPaymentTabs && paymentTab === 'crypto') ||
    (isMember && fiatOwed > 0 && !cardPaymentReady && isWeb3Enabled);
  const needsTokenStakeCompletion =
    showTokenCreditPaymentOptions &&
    isWeb3Enabled &&
    tokenAccommodationVal > 0 &&
    (paymentChoice === 'partial-tokens' || paymentChoice === 'full-tokens') &&
    tokensOwed > 0;
  const walletTokenBalance = Number(tokenBalanceAvailable || 0);
  const walletNativeCeloBalance = Number(
    balanceNativeAvailable ?? balanceCeloAvailable ?? 0,
  );
  const displayedNativeCeloBalance = Number(
    modalNativeCeloBalance ?? walletNativeCeloBalance,
  );
  const tokenContractAddress = BLOCKCHAIN_DAO_TOKEN?.address;
  const tokenExplorerUrl =
    tokenContractAddress && BLOCKCHAIN_EXPLORER_URL
      ? `${BLOCKCHAIN_EXPLORER_URL}/address/${tokenContractAddress}`
      : null;
  const tokenAmountToApply = Math.max(
    0,
    Math.min(walletTokenBalance, tokenAccommodationVal),
  );
  const isSameDayTokenBooking = dayjs(currentStay.start).isSame(dayjs(), 'day');
  const creditsAmountToApply = Math.max(
    0,
    Math.min(creditsBalance || 0, tokenAccommodationVal),
  );

  const isApplyCreditsEnabled =
    canUseTokenCreditUiActions &&
    !stayUsesTokens &&
    canApplyCreditsAtStart &&
    creditsAmountToApply > 0 &&
    !isApplyingCredits &&
    !isPreparingTokenStake &&
    !isStakeModalOpen;

  const isFullCreditsForAccommodation =
    creditsAmountToApply >= tokenAccommodationVal && tokenAccommodationVal > 0;

  const compactPaymentButtonClass =
    '!normal-case tracking-normal min-h-[36px] text-sm';

  const applyCreditsDisabledExplanation = useMemo(() => {
    if (stayUsesTokens) {
      return undefined;
    }
    if (isApplyCreditsEnabled || isApplyingCredits) {
      return undefined;
    }
    if (!canUseTokenCreditUiActions) {
      return t('stay_create_payment_method_locked');
    }
    if (tokenAccommodationVal <= 0) {
      return t('stay_create_apply_credits_disabled_no_eligible_amount');
    }
    if (creditsBalance <= 0) {
      return t('stay_create_apply_credits_disabled_no_balance');
    }
    if (!canApplyCreditsAtStart) {
      return t('stay_create_apply_credits_disabled_not_valid_at_checkin');
    }
    return undefined;
  }, [
    isApplyCreditsEnabled,
    isApplyingCredits,
    canUseTokenCreditUiActions,
    stayUsesTokens,
    tokenAccommodationVal,
    creditsBalance,
    canApplyCreditsAtStart,
    isStakeModalOpen,
    t,
  ]);

  const pendingModification = currentStay.pendingModification;
  const isAwaitingHostApproval = Boolean(
    pendingModification?.requiresHostApproval,
  );

  const {
    stakeTokens,
    isStaking,
    stakingProgress,
    resetStakingProgress,
    countStakedPlanNights,
  } = useBookingSmartContract({
    bookingNights: stakePlan?.bookingNights || [],
  });
  useEffect(() => {
    if (!isStakeModalOpen || !library || !account) return;
    let cancelled = false;
    (async () => {
      try {
        const nativeBalance = await library.getBalance(account);
        if (!cancelled) {
          setModalNativeCeloBalance(
            Number(utils.formatUnits(nativeBalance, 18)),
          );
        }
      } catch {
        if (!cancelled) {
          setModalNativeCeloBalance(null);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [isStakeModalOpen, library, account]);
  const nativeCelo = displayedNativeCeloBalance;
  const isLowCeloForStake = nativeCelo < MIN_CELO_FOR_GAS;

  const buildStakePlan = (stayToStake: Stay) => {
    const owed = computeTokensOwed(stayToStake);
    if (owed <= 0) return null;
    return buildStayTokenStakePlan(stayToStake, owed);
  };

  const handleApplyTokens = async () => {
    if (!showTokenCreditPaymentOptions) return;
    if (!canUseTokenCreditUiActions) return;
    if (isSameDayTokenBooking) return;
    if (!isWalletConnected || tokenAmountToApply <= 0) return;
    if (isCreditsModalOpen) return;
    setActionError(null);

    const requestedTokensWei = tokenBalanceToRequestedWei(
      tokenBalanceAvailable || '0',
      BLOCKCHAIN_DAO_TOKEN?.decimals || 18,
    );
    const payload =
      tokenAmountToApply >= tokenAccommodationVal
        ? { method: 'full-tokens' as const }
        : {
            method: 'partial-tokens' as const,
            appliedTokens: tokenAmountToApply,
            requestedTokensWei,
          };
    setIsPreparingTokenStake(true);
    try {
      const updated = await setStayPaymentMethod(currentStay._id, payload);
      const plan = buildStayTokenStakePlan(updated);
      if (!plan) throw new Error(t('stay_create_token_stake_plan_error'));
      setCurrentStay(updated);
      setStakePlan(plan);
      setStakeModalError(null);
      resetStakingProgress();
      setIsStakeModalOpen(true);
    } catch (err) {
      setActionError(parseMessageFromError(err));
    } finally {
      setIsPreparingTokenStake(false);
    }
  };

  const handleResumeTokenStake = () => {
    if (!showTokenCreditPaymentOptions) return;
    if (isSameDayTokenBooking) return;
    if (!isWalletConnected || tokensOwed <= 0) return;
    setActionError(null);
    const nextStakePlan = buildStakePlan(currentStay);
    if (!nextStakePlan) {
      setActionError(t('stay_create_token_stake_plan_error'));
      return;
    }
    setStakePlan(nextStakePlan);
    setStakeModalError(null);
    resetStakingProgress();
    setIsStakeModalOpen(true);
  };

  const closeStakeModal = () => {
    setIsStakeModalOpen(false);
    setStakeModalError(null);
    clearStakeConflict();
    setSkippedStakeNightsNotice(null);
    setStakePlan(null);
    resetStakingProgress();
  };

  const handleStakeTokens = async () => {
    if (!stakePlan) return;
    if (!isWalletConnected || !isWalletReady) {
      setStakeModalError(t('bookings_using_crypto_connect_wallet'));
      return;
    }
    if (isLowCeloForStake) {
      setStakeModalError(t('insufficient_celo_for_gas'));
      return;
    }

    setStakeModalError(null);
    clearStakeConflict();
    setActionError(null);
    let stayForStake = currentStay;
    let planForRecovery: StayTokenStakePlan | null = null;
    let stakeNightsKey: string | null = null;
    let isLeavingPage = false;
    try {
      if (isStayCheckoutDraft(stayForStake)) {
        const submitted = await submitStay(stayForStake._id);
        setCurrentStay(submitted);
        stayForStake = submitted;

        if (isStayAwaitingHostApproval(submitted)) {
          setIsStakeModalOpen(false);
          setStakePlan(null);
          isLeavingPage = true;
          router.replace(`/stay/${submitted._id}/pending`);
          return;
        }
      }

      const planToUse = buildStayTokenStakePlan(stayForStake) || stakePlan;
      if (!planToUse) {
        setStakeModalError(t('stay_create_token_stake_plan_error'));
        return;
      }
      planForRecovery = planToUse;
      setStakePlan(planToUse);
      // Nights already on chain revert with `date should be in the future`,
      // so a stake signs only what is left, one batch per segment rate.
      const stakeRun = await stakeStayTokenPlan({
        stayId: stayForStake._id,
        plan: planToUse,
        stakedNightCount: await countStakedPlanNights(planToUse.segments),
        stakeTokens,
      });
      const { result: stakingResult, nightsKey, skippedNights } = stakeRun;
      stakeNightsKey = nightsKey;
      const skippedNotice = skippedNights.length
        ? t('stay_create_token_stake_skipped_past_nights', {
            nights: formatStakeNights(skippedNights),
          })
        : null;
      if (stakeRun.onlyPastNightsLeft) {
        setSkippedStakeNightsNotice(
          `${skippedNotice} ${t('stay_create_token_stake_past_nights_unpayable')}`,
        );
        setIsStakeModalOpen(false);
        setStakePlan(null);
        return;
      }
      setSkippedStakeNightsNotice(skippedNotice);
      if (!stakingResult) {
        setStakeModalError(t('stay_create_token_stake_failed'));
        return;
      }
      if (stakingResult?.error || !stakingResult?.success?.transactionId) {
        if (
          catchStakeConflict(stakingResult?.error, stakeRun.stakedNightCount)
        ) {
          return;
        }
        const failure =
          formatStakeBookingErrorForUi(stakingResult?.error, t) ||
          t('stay_create_token_stake_failed');
        setStakeModalError(
          stakeRun.stakedNightCount > 0
            ? t('stay_create_token_stake_partial_failure', {
                staked: stakeRun.stakedNightCount,
                total: stakeRun.totalNightCount,
                message: failure,
              })
            : failure,
        );
        return;
      }

      if (stakingResult.success.transactionId === 'existing') {
        const storedTx = readPendingStayTokenStake(stayForStake._id, nightsKey);
        if (storedTx) {
          setIsVerifyingStake(true);
          try {
            const stakeResult = await stakeStayTokens(
              stayForStake._id,
              storedTx.transactionId,
            );
            clearPendingStayTokenStake(stayForStake._id);
            setCurrentStay(stakeResult.booking);
            setTokenStakeSuccessNotice(t('stay_create_token_stake_success'));
            setIsStakeModalOpen(false);
            setStakePlan(null);
            setStakeModalError(null);
            return;
          } catch (recoverErr) {
            try {
              const fresh = await getStay(stayForStake._id);
              setCurrentStay(fresh);
              if (computeTokensOwed(fresh) === 0) {
                clearPendingStayTokenStake(stayForStake._id);
                setTokenStakeSuccessNotice(
                  t('stay_create_token_stake_success'),
                );
                setIsStakeModalOpen(false);
                setStakePlan(null);
                setStakeModalError(null);
                return;
              }
            } catch {
              // ignore
            }
            setStakeModalError(formatStakeBookingErrorForUi(recoverErr, t));
            return;
          }
        }
        let freshAfterExisting: Stay;
        try {
          freshAfterExisting = await getStay(stayForStake._id);
        } catch {
          setStakeModalError(t('stay_create_token_stake_existing_conflict'));
          return;
        }
        setCurrentStay(freshAfterExisting);
        if (computeTokensOwed(freshAfterExisting) === 0) {
          clearPendingStayTokenStake(stayForStake._id);
          setTokenStakeSuccessNotice(t('stay_create_token_stake_success'));
          setIsStakeModalOpen(false);
          setStakePlan(null);
          setStakeModalError(null);
          return;
        }
        try {
          setIsVerifyingStake(true);
          const stakeResult = await stakeStayTokens(stayForStake._id, '', {
            syncBookingAlreadyOnChain: true,
          });
          clearPendingStayTokenStake(stayForStake._id);
          setCurrentStay(stakeResult.booking);
          setTokenStakeSuccessNotice(t('stay_create_token_stake_success'));
          setIsStakeModalOpen(false);
          setStakePlan(null);
          setStakeModalError(null);
          return;
        } catch {
          setStakeModalError(t('stay_create_token_stake_refresh_hint'));
          return;
        }
      }

      const txHash = stakingResult.success.transactionId;

      setIsVerifyingStake(true);
      const stakeResult = await stakeStayTokens(stayForStake._id, txHash);
      clearPendingStayTokenStake(stayForStake._id);
      setCurrentStay(stakeResult.booking);
      setTokenStakeSuccessNotice(t('stay_create_token_stake_success'));
      setIsStakeModalOpen(false);
      setStakePlan(null);
      setStakeModalError(null);
    } catch (err) {
      const msg = formatStakeBookingErrorForUi(err, t);
      const lower = msg.toLowerCase();
      const planSnapshot =
        planForRecovery ||
        buildStayTokenStakePlan(
          stayForStake,
          computeTokensOwed(stayForStake),
        ) ||
        stakePlan;
      if (
        planSnapshot &&
        (isExistingStakeConflictError(err) ||
          /booking already exists/i.test(lower))
      ) {
        const snapshotKey =
          stakeNightsKey || JSON.stringify(planSnapshot.bookingNights);
        const storedTx = readPendingStayTokenStake(
          stayForStake._id,
          snapshotKey,
        );
        if (storedTx) {
          try {
            setIsVerifyingStake(true);
            const stakeResult = await stakeStayTokens(
              stayForStake._id,
              storedTx.transactionId,
            );
            clearPendingStayTokenStake(stayForStake._id);
            setCurrentStay(stakeResult.booking);
            setTokenStakeSuccessNotice(t('stay_create_token_stake_success'));
            setIsStakeModalOpen(false);
            setStakePlan(null);
            setStakeModalError(null);
            return;
          } catch {
            // fall through
          }
        }
        try {
          const fresh = await getStay(stayForStake._id);
          setCurrentStay(fresh);
          if (computeTokensOwed(fresh) === 0) {
            clearPendingStayTokenStake(stayForStake._id);
            setTokenStakeSuccessNotice(t('stay_create_token_stake_success'));
            setIsStakeModalOpen(false);
            setStakePlan(null);
            setStakeModalError(null);
            return;
          }
        } catch {
          // ignore
        }
      }
      setStakeModalError(msg);
    } finally {
      if (!isLeavingPage) setIsVerifyingStake(false);
    }
  };

  const openCreditsConfirmationModal = () => {
    if (!showTokenCreditPaymentOptions) return;
    if (stayUsesTokens) return;
    if (
      !canUseTokenCreditUiActions ||
      !canApplyCreditsAtStart ||
      creditsAmountToApply <= 0
    )
      return;
    if (isStakeModalOpen) return;
    setCreditsModalError(null);
    setIsCreditsModalOpen(true);
  };

  const closeCreditsModal = () => {
    setIsCreditsModalOpen(false);
    setCreditsModalError(null);
  };

  const confirmApplyCredits = async () => {
    if (!showTokenCreditPaymentOptions) return;
    if (stayUsesTokens) return;
    if (
      !canUseTokenCreditUiActions ||
      !canApplyCreditsAtStart ||
      creditsAmountToApply <= 0
    )
      return;
    setCreditsModalError(null);
    setActionError(null);
    setIsApplyingCredits(true);
    let isLeavingPage = false;
    try {
      const payload =
        creditsAmountToApply >= tokenAccommodationVal
          ? { method: 'full-credits' as const }
          : {
              method: 'partial-credits' as const,
              appliedCredits: creditsAmountToApply,
            };
      let editableStay = currentStay;
      const updated = await setStayPaymentMethod(editableStay._id, payload);
      editableStay = updated;

      if (currentStay.status === 'draft') {
        editableStay = await submitStay(updated._id);
      }

      setCurrentStay(editableStay);
      if (isStayAwaitingHostApproval(editableStay)) {
        isLeavingPage = true;
        router.replace(`/stay/${editableStay._id}/pending`);
      }
      setIsCreditsModalOpen(false);
    } catch (err) {
      setCreditsModalError(parseMessageFromError(err));
    } finally {
      if (!isLeavingPage) setIsApplyingCredits(false);
    }
  };

  const handleCancelTokenPayment = async () => {
    if (!showTokenCreditPaymentOptions) return;
    if (!stayUsesTokens) return;
    if (!canChangePaymentMethod) return;
    setCreditsModalError(null);
    setActionError(null);
    setIsRevertingTokenPayment(true);
    let isLeavingPage = false;
    try {
      const targetStay = currentStay;
      const updated = await setStayPaymentMethod(targetStay._id, {
        method: 'fiat',
      });
      let editableStay = updated;

      if (targetStay.status === 'draft') {
        editableStay = await submitStay(updated._id);
      }

      setCurrentStay(editableStay);
      if (isStayAwaitingHostApproval(editableStay)) {
        isLeavingPage = true;
        router.replace(`/stay/${editableStay._id}/pending`);
      }
    } catch (err) {
      setActionError(parseMessageFromError(err));
    } finally {
      if (!isLeavingPage) setIsRevertingTokenPayment(false);
    }
  };

  const payStakeConflictInFiat = async () => {
    await handleCancelTokenPayment();
    closeStakeModal();
  };

  const handleToggleOption = async (
    payload: Parameters<typeof updateStayOptions>[1],
  ) => {
    setActionError(null);
    setIsSavingOptions(true);
    try {
      const updated = await updateStayOptions(currentStay._id, payload);
      setCurrentStay(updated);
    } catch (err) {
      setActionError(parseMessageFromError(err));
    } finally {
      setIsSavingOptions(false);
    }
  };

  const persistEventTicketOptions = async (payload: {
    ticketOption?: string | null;
    eventDiscount?: string | null;
  }) => {
    setActionError(null);
    setIsSavingOptions(true);
    try {
      const updated = await updateStayOptions(currentStay._id, payload);
      setCurrentStay(updated);
    } catch (err) {
      setActionError(parseMessageFromError(err));
    } finally {
      setIsSavingOptions(false);
    }
  };

  /**
   * The stay is created before the guest lands here, so a ticket chosen on the
   * event page can arrive in the URL without ever being written to the stay.
   * Save it once the options confirm it is real, so checkout prices the ticket
   * the guest actually picked.
   */
  const healedTicketRef = useRef<string | null>(null);
  useEffect(() => {
    if (!stayEventId || isFriend) return;
    if (currentStay.ticketOption?.name) return;
    if (!queryTicketName || isLoadingEventTickets) return;
    const match = eventTicketOptions.find(
      (option) => option.name === queryTicketName,
    );
    if (!match) return;
    const key = `${currentStay._id}_${queryTicketName}`;
    if (healedTicketRef.current === key) return;
    healedTicketRef.current = key;
    setSelectedTicketOption(match);
    if (queryDiscountCode) setEventDiscountCode(queryDiscountCode);
    void persistEventTicketOptions({
      ticketOption: queryTicketName,
      ...(queryDiscountCode ? { eventDiscount: queryDiscountCode } : {}),
    });
  }, [
    stayEventId,
    isFriend,
    currentStay._id,
    currentStay.ticketOption?.name,
    queryTicketName,
    queryDiscountCode,
    isLoadingEventTickets,
    eventTicketOptions,
  ]);

  const handleSelectTicketOption = (ticket: object) => {
    const next = ticket as TicketOption;
    setSelectedTicketOption(next);
    void persistEventTicketOptions({
      ticketOption: next.name,
      eventDiscount: normalizeDiscountCode(eventDiscountCode) || null,
    });
  };

  const handleEventDiscountValidated = (code: string) => {
    const normalizedCode = normalizeDiscountCode(code);
    setEventDiscountCode(normalizedCode);
    if (!selectedTicketOption?.name) return;
    void persistEventTicketOptions({
      ticketOption: selectedTicketOption.name,
      eventDiscount: normalizedCode || null,
    });
  };

  const handleTeamBookingToggle = async (nextValue: boolean) => {
    if (isSavingTeamBooking) return;

    const previousStay = currentStay;
    if (!preTeamPriceLockRef.current && !previousStay.isTeamBooking) {
      preTeamPriceLockRef.current = previousStay.priceLock ?? null;
    }

    setActionError(null);
    setIsSavingTeamBooking(true);
    setCurrentStay(
      applyOptimisticTeamBookingToStay(
        previousStay,
        nextValue,
        preTeamPriceLockRef.current,
      ),
    );

    try {
      const updated = await updateStayOptions(previousStay._id, {
        isTeamBooking: nextValue,
      });
      setCurrentStay(updated);
      if (!updated.isTeamBooking) {
        preTeamPriceLockRef.current = null;
      }
    } catch (err) {
      setCurrentStay(previousStay);
      setActionError(parseMessageFromError(err));
    } finally {
      setIsSavingTeamBooking(false);
    }
  };

  useEffect(() => {
    if (!shouldSkipFood || !currentStay._id) return;
    const alreadyNoFood =
      currentStay.foodOption === 'no_food' &&
      (currentStay.foodOptionId == null || currentStay.foodOptionId === '');
    if (alreadyNoFood) return;
    let cancelled = false;
    void (async () => {
      try {
        const updated = await updateStayOptions(currentStay._id, {
          foodOption: 'no_food',
          foodOptionId: null,
        });
        if (!cancelled) setCurrentStay(updated);
      } catch (err) {
        if (!cancelled) setActionError(parseMessageFromError(err));
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [
    shouldSkipFood,
    currentStay._id,
    currentStay.foodOption,
    currentStay.foodOptionId,
  ]);

  useEffect(() => {
    if (!showFoodSection || shouldSkipFood) return;
    if (currentStay.status !== 'draft') return;
    if (!defaultFoodIdForDraftAutoSelect) return;
    // Without the listing an hourly stay cannot be told apart, and gets no food.
    if (currentStay.listing && !listing) return;

    const pool =
      selectableFoodOptions.length > 0 ? selectableFoodOptions : foodOptions;
    const hasValidPackage =
      currentStay.foodOption === 'food_package' &&
      Boolean(currentStay.foodOptionId) &&
      pool.some((o) => o._id === currentStay.foodOptionId);

    if (hasValidPackage) {
      draftFoodDefaultAppliedRef.current = currentStay._id;
      return;
    }

    if (
      isFoodOptional &&
      draftFoodDefaultAppliedRef.current === currentStay._id
    )
      return;

    let cancelled = false;
    void (async () => {
      try {
        const updated = await updateStayOptions(currentStay._id, {
          foodOption: 'food_package',
          foodOptionId: defaultFoodIdForDraftAutoSelect,
        });
        if (!cancelled) {
          setCurrentStay(updated);
          draftFoodDefaultAppliedRef.current = currentStay._id;
        }
      } catch (err) {
        if (!cancelled) setActionError(parseMessageFromError(err));
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [
    showFoodSection,
    shouldSkipFood,
    isFoodOptional,
    currentStay.status,
    currentStay._id,
    currentStay.listing,
    listing,
    currentStay.foodOption,
    currentStay.foodOptionId,
    defaultFoodIdForDraftAutoSelect,
    selectableFoodOptions,
    foodOptions,
  ]);

  const patchUserPreference = async (
    attribute: 'diet' | 'sharedAccomodation',
    value: string | string[],
  ) => {
    if (!authUser?._id || !platform?.user?.patch) return;
    setPreferencesError(null);
    setIsSavingPreferences(true);
    try {
      await patchUserAndSyncAuthStore({
        platform,
        userId: authUser._id,
        patchBody: {
          preferences: {
            ...authUser.preferences,
            [attribute]: value,
          },
        },
        setUser,
        refetchUser,
      });
    } catch (err) {
      setPreferencesError(parseMessageFromError(err));
    } finally {
      setIsSavingPreferences(false);
    }
  };

  const handleStayMessageBlur = async () => {
    const trimmed = stayMessage.trim();
    const prev = (currentStay.message || '').trim();
    if (trimmed === prev) return;
    setPreferencesError(null);
    setIsSavingStayMessage(true);
    try {
      const updated = await updateStayOptions(currentStay._id, {
        message: trimmed,
      });
      setCurrentStay(updated);
    } catch (err) {
      setPreferencesError(parseMessageFromError(err));
    } finally {
      setIsSavingStayMessage(false);
    }
  };

  /**
   * `wallet` is set when Apple Pay authorised the stay instead of the card
   * field: its payment method stands in for the one we would have built from
   * the card, and its sheet has to come down before any 3DS challenge.
   */
  const handleConfirmAndPay = async (wallet?: {
    paymentMethodId: string;
    onReadyFor3ds: () => void;
  }) => {
    if (!hasValidEventTicket) {
      setActionError(t('bookings_error_no_ticket_option'));
      return;
    }
    setActionError(null);
    setIsProcessing(true);
    // Router navigation is async, so releasing the button in `finally` would
    // hand it back enabled for the frames before the next page paints — long
    // enough for a second click to POST /stays/:id/submit again.
    let isLeavingPage = false;
    const stayPaymentPoint =
      Math.round(
        Number(currentStay.duration ?? currentStay.adults ?? 0) || 0,
      ) || 1;
    void logMetric({
      event: 'stay-payment-started',
      category: 'co-housing',
      value: 'payment',
      point: stayPaymentPoint,
      ...stayMetricFields,
    });
    try {
      let workingStay = currentStay;
      if (isStayCheckoutDraft(workingStay)) {
        workingStay = await submitStay(workingStay._id);
        setCurrentStay(workingStay);
      }

      if (isStayAwaitingHostApproval(workingStay)) {
        isLeavingPage = true;
        router.replace(`/stay/${workingStay._id}/pending`);
        return;
      }

      if (isStayPaid(workingStay)) {
        isLeavingPage = true;
        router.push(`/stay/${workingStay._id}/confirmation`);
        return;
      }

      const liveFiatOwed = computeFiatOwed(workingStay);
      let stripePaymentMethodId = '';

      if (liveFiatOwed > 0.005) {
        if (!isMember) {
          isLeavingPage = true;
          router.push(`/stay/${workingStay._id}/payment`);
          return;
        }

        if (wallet) {
          stripePaymentMethodId = wallet.paymentMethodId;
        } else {
          if (!cardPaymentReady) {
            setActionError(t('stay_create_card_unavailable'));
            return;
          }

          if (!stripe) {
            setActionError(t('stay_create_stripe_not_ready'));
            return;
          }

          const card = elements?.getElement(CardElement) ?? null;
          if (!card) {
            setActionError(t('stay_create_card_required'));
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
          stripePaymentMethodId = paymentMethod.id;
        }
      }

      const outcome = await checkoutStayWithStripe({
        stayId: workingStay._id,
        paymentMethodId: stripePaymentMethodId,
        stripe,
        onReadyFor3ds: wallet?.onReadyFor3ds,
      });
      if (outcome.status === 'finalising') {
        setIsFinalising(true);
        return;
      }
      if (outcome.status === 'stripe-not-ready') {
        setActionError(t('stay_create_stripe_not_ready'));
        return;
      }
      if (outcome.status === 'failed') {
        setActionError(outcome.message || t('stay_create_payment_failed'));
        return;
      }

      if (outcome.checkout?.needsTokenStake) {
        await refetchStay();
        setActionError(t('stay_create_token_stake_required'));
        return;
      }

      const refreshed = await refetchStay();
      if (refreshed && isStayPaid(refreshed)) {
        isLeavingPage = true;
        router.push(`/stay/${refreshed._id}/confirmation`);
      } else if (refreshed && isStayAwaitingPayment(refreshed)) {
        setActionError(
          t('stay_create_unexpected_status', {
            status: refreshed.status,
          }),
        );
      } else {
        setActionError(
          t('stay_create_unexpected_status', {
            status: refreshed?.status || workingStay.status,
          }),
        );
      }
    } catch (err) {
      setActionError(parseMessageFromError(err));
    } finally {
      if (!isLeavingPage) setIsProcessing(false);
    }
  };

  const refreshCurrentStay = async () => {
    const next = await refetchStay();
    if (next) setCurrentStay(next);
  };

  const isFriendsBookingOwner =
    !!currentStay.isFriendsBooking && currentStay.createdBy === authUser?._id;

  const handleSendToFriends = async () => {
    setActionError(null);
    setIsInvitingFriends(true);
    try {
      let workingStay = currentStay;
      // The server refuses to invite friends to a draft.
      if (isStayCheckoutDraft(workingStay)) {
        workingStay = await submitStay(workingStay._id);
        setCurrentStay(workingStay);
      }
      const result = await sendStayToFriends(workingStay._id);
      setFriendsInvite(result);
    } catch (err) {
      setActionError(parseMessageFromError(err));
    } finally {
      setIsInvitingFriends(false);
    }
  };

  const handleWalletPayment = async (
    paymentMethodId: string,
    complete: WalletPayComplete,
  ) => {
    try {
      await handleConfirmAndPay({
        paymentMethodId,
        onReadyFor3ds: () => complete('success'),
      });
      // `handleConfirmAndPay` reports its own failures through `actionError`,
      // so the sheet follows whatever it put on screen.
      complete(actionErrorRef.current ? 'fail' : 'success');
    } catch (err) {
      complete('fail');
      setActionError(parseMessageFromError(err));
    }
  };

  const cover =
    listing?.photos && listing.photos.length > 0
      ? `${cdn}${listing.photos[0]}-post-md.jpg`
      : null;

  return (
    <main
      id="main-content"
      className="w-full max-w-screen-sm mx-auto p-4 md:p-6 pb-24 md:pb-12"
    >
      <div className="relative flex items-center min-h-[2.75rem] mb-4">
        {/* Back leads into the owner's edit flow, which a friend cannot use. */}
        {!isFriend && (
          <BookingBackButton
            onClick={() =>
              router.push(buildStayCreateHrefFromStay(currentStay))
            }
            name={t('buttons_back')}
            className="relative z-10"
          />
        )}
        <div className="absolute inset-0 flex justify-center items-center pointer-events-none px-4">
          <Heading
            level={1}
            className="text-2xl md:text-3xl pb-0 mt-0 text-center"
          >
            <span>
              {isMember
                ? t('stay_create_checkout_title')
                : t('stay_create_checkout_request_title')}
            </span>
          </Heading>
        </div>
      </div>

      <FriendsBookingBlock
        isFriendsBooking={isFriendsBookingOwner}
        friendEmails={currentStay.friendEmails}
      />

      {showCreditsTokensGuideCta && !useCardPaymentPrimaryCta && (
        <BookingSurface
          as="div"
          tone="soft"
          padding="md"
          className="mb-6 border border-foreground/[0.08]"
        >
          <p className="text-sm font-semibold text-gray-900 mb-1">
            {t('stay_checkout_cta_full_checkout_title')}
          </p>
          <p className="text-sm text-muted-foreground">
            {t('stay_checkout_cta_full_checkout_body')}
          </p>
        </BookingSurface>
      )}

      {isAwaitingHostApproval && (
        <BookingSurface
          as="div"
          role="status"
          tone="soft"
          padding="md"
          className="mb-6 !border-0 !bg-amber-50 shadow-sm !ring-1 !ring-amber-200/80"
        >
          <p className="text-sm text-amber-900">
            {t('stay_pending_modification_notice', {
              end: dayjs(
                pendingModification!.overrides?.end ?? currentStay.end,
              ).format('MMM D, YYYY'),
            })}
          </p>
        </BookingSurface>
      )}

      <div className="mt-6 flex flex-col gap-6">
        <BookingSurface
          as="section"
          tone="elevated"
          padding="lg"
          aria-labelledby="trip-summary-heading"
        >
          <Heading id="trip-summary-heading" level={2} className="text-lg mb-4">
            {t('stay_create_your_trip')}
          </Heading>
          <div className="flex flex-col gap-5">
            <div className="flex gap-4 flex-1 min-w-0">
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
                  width={96}
                  height={96}
                  className="w-24 h-24 rounded-xl object-cover flex-shrink-0"
                />
              )}
              <div className="flex-1 min-w-0">
                <p className="font-semibold text-gray-900 break-words">
                  {listing?.name || t('stay_create_listing_unknown')}
                </p>
                <p className="text-sm text-gray-600 mt-1">
                  <time dateTime={currentStay.start}>
                    {isHourly
                      ? String(
                          getPropertyLocalDateTime(
                            TIME_ZONE,
                            currentStay.start,
                          ),
                        )
                      : dayjs(currentStay.start).format('MMM D, YYYY')}
                  </time>{' '}
                  –{' '}
                  <time dateTime={currentStay.end}>
                    {isHourly
                      ? String(
                          getPropertyLocalDateTime(TIME_ZONE, currentStay.end),
                        )
                      : dayjs(currentStay.end).format('MMM D, YYYY')}
                  </time>
                </p>
                <p className="text-sm text-gray-600">
                  {t('stay_create_guests_summary', {
                    adults: currentStay.adults,
                    children: currentStay.children || 0,
                  })}
                </p>
                <p className="text-sm text-gray-600">
                  {isHourly
                    ? t('stay_create_hours_summary', {
                        count: currentStay.duration,
                      })
                    : t('bookings_dates_nights_selected', {
                        count: currentStay.duration,
                      })}
                </p>
              </div>
            </div>
            {!isFriend &&
              (bookingSettings?.pickUpEnabled ||
                stayBookingGuestCount >= 2 ||
                (canCreateTeamBooking && isStayCheckoutDraft(currentStay))) && (
                <div className="w-full border-t border-foreground/[0.08] pt-5">
                  <p className="text-sm font-semibold text-gray-900 mb-3">
                    {t('stay_create_options_title')}
                  </p>
                  <div className="flex flex-col gap-3">
                    {bookingSettings?.pickUpEnabled && (
                      <Checkbox
                        isChecked={!!currentStay.doesNeedPickup}
                        onChange={() =>
                          handleToggleOption({
                            doesNeedPickup: !currentStay.doesNeedPickup,
                          })
                        }
                        isEnabled={!isSavingOptions}
                        id="opt-pickup"
                      >
                        {t('stay_create_option_pickup')}
                      </Checkbox>
                    )}
                    {stayBookingGuestCount >= 2 && (
                      <Checkbox
                        isChecked={!!currentStay.doesNeedSeparateBeds}
                        onChange={() =>
                          handleToggleOption({
                            doesNeedSeparateBeds:
                              !currentStay.doesNeedSeparateBeds,
                          })
                        }
                        isEnabled={!isSavingOptions}
                        id="opt-separate"
                      >
                        {t('stay_create_option_separate_beds')}
                      </Checkbox>
                    )}
                    {canCreateTeamBooking &&
                      isStayCheckoutDraft(currentStay) && (
                        <div className="flex flex-row justify-between items-center gap-3 [&_.switch]:mb-0">
                          <span id="opt-team-booking-label" className="text-sm">
                            {t('stay_create_option_team_booking')}
                          </span>
                          <Switch
                            disabled={isSavingTeamBooking}
                            name="stay-checkout-team-booking"
                            label=""
                            labelledBy="opt-team-booking-label"
                            onChange={(nextValue) => {
                              void handleTeamBookingToggle(nextValue);
                            }}
                            checked={!!currentStay.isTeamBooking}
                          />
                        </div>
                      )}
                  </div>
                </div>
              )}
          </div>
        </BookingSurface>

        {/* The ticket is already decided — shown, not asked for again. */}
        {!isFriend &&
          Boolean(stayEventId) &&
          Boolean(stayEvent?.paid) &&
          preChosenTicketName && (
            <BookingSurface as="section" tone="elevated" padding="lg">
              <div className="flex items-center justify-between gap-4">
                <span className="text-sm text-gray-600">
                  {t('bookings_dates_step_tickets_title')}
                </span>
                <strong className="text-sm">
                  {preChosenTicketName.split('_').join(' ')}
                </strong>
              </div>
            </BookingSurface>
          )}

        {showEventTicketSelection && (
          <BookingSurface as="section" tone="elevated" padding="lg">
            {isLoadingEventTickets ? (
              <div className="flex justify-center py-6">
                <Spinner />
              </div>
            ) : eventTicketOptions.length > 0 ? (
              <TicketOptions
                items={eventTicketOptions}
                selectTicketOption={handleSelectTicketOption}
                selectedTicketOption={selectedTicketOption}
                discountCode={eventDiscountCode}
                setDiscountCode={setEventDiscountCode}
                eventId={stayEventId}
                onDiscountValidated={handleEventDiscountValidated}
              />
            ) : (
              <p className="text-sm text-gray-600">
                {t('bookings_error_no_ticket_option')}
              </p>
            )}
            {!isLoadingEventTickets &&
              eventTicketOptions.length > 0 &&
              !hasValidEventTicket && (
                <p className="mt-3 text-sm text-error">
                  {t('bookings_error_no_ticket_option')}
                </p>
              )}
          </BookingSurface>
        )}

        {/* Volunteers already gave diet and host notes in the application
            form, so re-asking here would collect the same answers twice. */}
        {!isVolunteerApplication && (
          <BookingSurface
            as="section"
            tone="elevated"
            padding="lg"
            aria-labelledby="preferences-heading"
          >
            <Heading
              id="preferences-heading"
              level={2}
              className="text-lg mb-2"
            >
              {t('stay_create_preferences_section_title')}
            </Heading>
            {/* The booker of a friends booking is not staying, so their profile is not asked about. */}
            {!isFriendsBookingOwner && (
              <>
                <p className="text-sm text-gray-600 mb-4">
                  {t('stay_create_preferences_section_intro')}
                </p>
                {preferencesError && (
                  <div className="mb-4">
                    <ErrorMessage error={preferencesError} />
                  </div>
                )}
                <Select
                  label={t('settings_dietary_preferences')}
                  value={toSingleDiet(userPreferences.diet)}
                  onChange={(value: string) => {
                    setUserPreferences((prev) => ({ ...prev, diet: value }));
                    void patchUserPreference('diet', value);
                  }}
                  options={dietOptions}
                  className="mb-4"
                />
                {APP_NAME && (
                  <Select
                    label={t('settings_shared_accommodation_preference')}
                    value={userPreferences.sharedAccomodation}
                    options={SHARED_ACCOMMODATION_PREFERENCES}
                    className="mb-4"
                    onChange={(value) => {
                      setUserPreferences((prev) => ({
                        ...prev,
                        sharedAccomodation: value,
                      }));
                      void patchUserPreference('sharedAccomodation', value);
                    }}
                    isRequired
                    isDisabled={isSavingPreferences}
                  />
                )}
              </>
            )}
            {/* The dietary/accommodation selects above patch the friend's own
                user record, but host notes are a stay option they cannot
                write. */}
            {!isFriend && (
              <div className="flex flex-col gap-2">
                <label
                  htmlFor="stay-host-notes"
                  className="font-medium text-complimentary-light text-sm"
                >
                  {t('stay_create_preferences_host_notes_label')}
                </label>
                <Textarea
                  id="stay-host-notes"
                  value={stayMessage}
                  onChange={(e) => setStayMessage(e.target.value)}
                  onBlur={() => void handleStayMessageBlur()}
                  placeholder={t(
                    'stay_create_preferences_host_notes_placeholder',
                  )}
                  disabled={isSavingStayMessage || isSavingOptions}
                  className="border-2 border-neutral text-complimentary-core text-sm rounded-lg min-h-[88px]"
                />
              </div>
            )}
          </BookingSurface>
        )}

        {showFoodSection && (
          <BookingSurface
            as="section"
            tone="elevated"
            padding="lg"
            aria-labelledby="stay-food-heading"
          >
            <Heading id="stay-food-heading" level={2} className="text-lg mb-4">
              {t('bookings_food_step_title')}
            </Heading>
            <div className="flex flex-col gap-6">
              {isGuestSelectMode && (
                <div className="flex flex-col gap-4">
                  {selectableFoodOptions.map((option) => {
                    const isSelected = resolvedGuestFoodId === option._id;
                    const optionPricePerNight =
                      currentStay.volunteerInfo?.bookingType === 'residence'
                        ? 0
                        : option.price;
                    const optionTotal =
                      optionPricePerNight *
                      (currentStay.adults ?? 0) *
                      durationNights;
                    const photos = option.photos ?? [];
                    const currentPhotoIndex =
                      foodPhotoSlideByOptionId[option._id] ?? 0;
                    const setCurrentPhotoIndex = (next: number) => {
                      setFoodPhotoSlideByOptionId((prev) => ({
                        ...prev,
                        [option._id]: next,
                      }));
                    };
                    return (
                      <div
                        key={option._id}
                        className="rounded-lg border border-gray-200 bg-gray-50/80 p-4 flex gap-4"
                      >
                        <div className="w-24 h-24 shrink-0 rounded-lg overflow-hidden bg-gray-200 relative">
                          {photos.length > 0 ? (
                            <>
                              <img
                                src={`${cdn}${photos[currentPhotoIndex]}-post-md.jpg`}
                                alt=""
                                className="w-full h-full object-cover"
                              />
                              {photos.length > 1 && (
                                <>
                                  <button
                                    type="button"
                                    className="absolute left-0 top-1/2 -translate-y-1/2 p-0.5 bg-white/80 rounded-r text-gray-800 hover:bg-white"
                                    onClick={(e) => {
                                      e.preventDefault();
                                      setCurrentPhotoIndex(
                                        currentPhotoIndex === 0
                                          ? photos.length - 1
                                          : currentPhotoIndex - 1,
                                      );
                                    }}
                                  >
                                    <ChevronLeft className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    className="absolute right-0 top-1/2 -translate-y-1/2 p-0.5 bg-white/80 rounded-l text-gray-800 hover:bg-white"
                                    onClick={(e) => {
                                      e.preventDefault();
                                      setCurrentPhotoIndex(
                                        currentPhotoIndex >= photos.length - 1
                                          ? 0
                                          : currentPhotoIndex + 1,
                                      );
                                    }}
                                  >
                                    <ChevronRight className="w-3.5 h-3.5" />
                                  </button>
                                  <span className="absolute bottom-0.5 right-0.5 bg-white/80 text-[10px] px-1 rounded">
                                    {currentPhotoIndex + 1}/{photos.length}
                                  </span>
                                </>
                              )}
                            </>
                          ) : null}
                        </div>
                        <div className="flex-1 min-w-0 flex flex-col gap-2">
                          <div className="flex justify-between items-start gap-2">
                            <div className="min-w-0">
                              <p
                                id={`stay-food-option-label-${option._id}`}
                                className="font-medium text-gray-900"
                              >
                                {option.name}
                              </p>
                              {option.description && (
                                <div
                                  className="text-sm text-gray-600 mt-0.5 line-clamp-2"
                                  dangerouslySetInnerHTML={{
                                    __html: option.description,
                                  }}
                                />
                              )}
                            </div>
                            <div className="flex items-center gap-2 [&_.switch]:mb-0 shrink-0">
                              <span
                                className={`text-sm font-medium ${
                                  isSelected ? 'text-success' : 'text-gray-700'
                                }`}
                              >
                                {isSelected
                                  ? `✓ ${t('bookings_food_included')}`
                                  : `✗ ${t('bookings_food_not_included')}`}
                              </span>
                              <Switch
                                disabled={
                                  isSavingOptions ||
                                  (isSelected && !isFoodOptional)
                                }
                                name={`stay-food-${option._id}`}
                                labelledBy={`stay-food-option-label-${option._id}`}
                                onChange={() => {
                                  void handleToggleOption(
                                    isSelected
                                      ? {
                                          foodOption: 'no_food',
                                          foodOptionId: null,
                                        }
                                      : {
                                          foodOption: 'food_package',
                                          foodOptionId: option._id,
                                        },
                                  );
                                }}
                                checked={isSelected}
                                label=""
                              />
                            </div>
                          </div>
                          {isSelected &&
                            optionPricePerNight > 0 &&
                            durationNights > 0 &&
                            !currentStay.isTeamBooking && (
                              <div className="text-sm mt-0.5 flex flex-col gap-0.5 text-gray-700">
                                <p>
                                  {t('bookings_food_price_per_day_x_days', {
                                    price: priceFormat(optionPricePerNight),
                                    days: durationNights,
                                  })}
                                </p>
                                <p>
                                  {t('bookings_food_total_for_stay')}:{' '}
                                  {priceFormat(optionTotal)}
                                </p>
                              </div>
                            )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {!isGuestSelectMode &&
                activeFoodOption &&
                activeFoodOption.name !== 'no_food' &&
                eventFoodOptionSet && (
                  <div className="rounded-lg border border-gray-200 bg-gray-50/80 p-4 flex gap-4">
                    {(activeFoodOption.photos ?? []).length > 0 && (
                      <StayCheckoutFoodPhotoPreview
                        option={activeFoodOption}
                        photoSlideByOptionId={foodPhotoSlideByOptionId}
                        setPhotoSlideByOptionId={setFoodPhotoSlideByOptionId}
                        cdnUrl={cdn}
                      />
                    )}
                    <div className="flex-1 min-w-0 flex flex-col gap-2">
                      <div className="flex justify-between items-start gap-2">
                        <div className="min-w-0">
                          <p className="font-medium text-gray-900">
                            {activeFoodOption.name}
                          </p>
                          {activeFoodOption.description && (
                            <div
                              className="text-sm text-gray-600 mt-0.5 line-clamp-2"
                              dangerouslySetInnerHTML={{
                                __html: activeFoodOption.description,
                              }}
                            />
                          )}
                        </div>
                        <div className="flex items-center gap-2 [&_.switch]:mb-0 shrink-0">
                          <span
                            className={`text-sm font-medium ${
                              currentStay.foodOption === 'food_package'
                                ? 'text-success'
                                : 'text-gray-700'
                            }`}
                          >
                            {currentStay.foodOption === 'food_package'
                              ? `✓ ${t('bookings_food_included')}`
                              : `✗ ${t('bookings_food_not_included')}`}
                          </span>
                          <Switch
                            disabled={
                              isSavingOptions ||
                              (currentStay.foodOption === 'food_package' &&
                                !isFoodOptional)
                            }
                            name="stay-food-fixed"
                            onChange={() => {
                              const nextOn =
                                currentStay.foodOption !== 'food_package';
                              void handleToggleOption(
                                nextOn
                                  ? {
                                      foodOption: 'food_package',
                                      foodOptionId: activeFoodOption._id,
                                    }
                                  : {
                                      foodOption: 'no_food',
                                      foodOptionId: null,
                                    },
                              );
                            }}
                            checked={currentStay.foodOption === 'food_package'}
                            label=""
                          />
                        </div>
                      </div>
                      {currentStay.foodOption !== 'food_package' &&
                        isFoodOptional &&
                        isFoodAvailable &&
                        foodTotalForStay > 0 &&
                        !currentStay.isTeamBooking && (
                          <p className="text-sm text-gray-700">
                            {t('bookings_food_save_by_opting_out', {
                              amount: priceFormat(foodTotalForStay),
                            })}
                          </p>
                        )}
                      {isFoodAvailable &&
                        currentStay.foodOption === 'food_package' &&
                        durationNights > 0 &&
                        !currentStay.isTeamBooking &&
                        (foodPricePerNight ?? 0) > 0 && (
                          <div className="text-sm mt-0.5 flex flex-col gap-0.5 text-gray-700">
                            <p>
                              {t('bookings_food_price_per_day_x_days', {
                                price: priceFormat(foodPricePerNight || 0),
                                days: durationNights,
                              })}
                            </p>
                            <p>
                              {t('bookings_food_total_for_stay')}:{' '}
                              {priceFormat(foodTotalForStay)}
                            </p>
                          </div>
                        )}
                    </div>
                  </div>
                )}

              {!isGuestSelectMode &&
                isFoodAvailable &&
                !(
                  activeFoodOption &&
                  activeFoodOption.name !== 'no_food' &&
                  eventFoodOptionSet
                ) &&
                activeFoodOption &&
                activeFoodOption.name !== 'no_food' && (
                  <div className="rounded-lg border border-gray-200 bg-gray-50/80 p-4 flex gap-4">
                    {(activeFoodOption.photos ?? []).length > 0 && (
                      <StayCheckoutFoodPhotoPreview
                        option={activeFoodOption}
                        photoSlideByOptionId={foodPhotoSlideByOptionId}
                        setPhotoSlideByOptionId={setFoodPhotoSlideByOptionId}
                        cdnUrl={cdn}
                      />
                    )}
                    <div className="flex-1 min-w-0 flex flex-col gap-2">
                      <div className="flex justify-between items-start gap-2">
                        <div className="min-w-0">
                          <p
                            id={`stay-food-option-label-${activeFoodOption._id}`}
                            className="font-medium text-gray-900"
                          >
                            {t('booking_add_food')} {activeFoodOption.name}
                          </p>
                          {activeFoodOption.description && (
                            <div
                              className="text-sm text-gray-600 mt-0.5 line-clamp-2"
                              dangerouslySetInnerHTML={{
                                __html: activeFoodOption.description,
                              }}
                            />
                          )}
                        </div>
                        <div className="flex items-center gap-2 [&_.switch]:mb-0 shrink-0">
                          <span
                            className={`text-sm font-medium ${
                              currentStay.foodOption === 'food_package'
                                ? 'text-success'
                                : 'text-gray-700'
                            }`}
                          >
                            {currentStay.foodOption === 'food_package'
                              ? `✓ ${t('bookings_food_included')}`
                              : `✗ ${t('bookings_food_not_included')}`}
                          </span>
                          <Switch
                            disabled={
                              isSavingOptions ||
                              (currentStay.foodOption === 'food_package' &&
                                !isFoodOptional)
                            }
                            name="stay-food-optional"
                            labelledBy={`stay-food-option-label-${activeFoodOption._id}`}
                            onChange={() => {
                              const nextOn =
                                currentStay.foodOption !== 'food_package';
                              void handleToggleOption(
                                nextOn
                                  ? {
                                      foodOption: 'food_package',
                                      foodOptionId: activeFoodOption._id,
                                    }
                                  : {
                                      foodOption: 'no_food',
                                      foodOptionId: null,
                                    },
                              );
                            }}
                            checked={currentStay.foodOption === 'food_package'}
                            label=""
                          />
                        </div>
                      </div>
                      {currentStay.foodOption !== 'food_package' &&
                        isFoodOptional &&
                        foodTotalForStay > 0 &&
                        !currentStay.isTeamBooking && (
                          <p className="text-sm text-gray-700">
                            {t('bookings_food_save_by_opting_out', {
                              amount: priceFormat(foodTotalForStay),
                            })}
                          </p>
                        )}
                      {currentStay.foodOption === 'food_package' &&
                        durationNights > 0 &&
                        !currentStay.isTeamBooking &&
                        (foodPricePerNight ?? 0) > 0 && (
                          <div className="text-sm mt-0.5 flex flex-col gap-0.5 text-gray-700">
                            <p>
                              {t('bookings_food_price_per_day_x_days', {
                                price: priceFormat(foodPricePerNight || 0),
                                days: durationNights,
                              })}
                            </p>
                            <p>
                              {t('bookings_food_total_for_stay')}:{' '}
                              {priceFormat(foodTotalForStay)}
                            </p>
                          </div>
                        )}
                    </div>
                  </div>
                )}

              {!isFoodAvailable && (
                <p className="text-sm text-gray-700">
                  {t('food_no_food_available')}
                </p>
              )}

              {(currentStay.foodOption !== 'food_package' ||
                !isFoodAvailable) && (
                <Information className="hidden sm:flex">
                  {t('food_no_food_disclaimer')}
                </Information>
              )}
            </div>
          </BookingSurface>
        )}

        <BookingSurface
          as="section"
          tone="elevated"
          padding="lg"
          aria-labelledby="summary-heading"
        >
          <Heading id="summary-heading" level={2} className="text-lg mb-4">
            {t('stay_create_summary_title')}
          </Heading>
          {tokenStakeSuccessNotice && (
            <Information className="mb-4">
              {tokenStakeSuccessNotice}
            </Information>
          )}
          {!isStakeModalOpen && skippedStakeNightsNotice && (
            <Information className="mb-4">
              {skippedStakeNightsNotice}
            </Information>
          )}
          {priceLock ? (
            <div className="flex flex-col gap-2 text-sm">
              <div className="flex flex-col gap-1">
                <div className="flex justify-between items-baseline gap-2">
                  <span className="text-gray-600">
                    {t('stay_create_line_accommodation')}
                  </span>
                  <div className="text-right text-gray-900">
                    {accommodationPriceDetail?.showGrossStrikeThrough ? (
                      <div className="flex flex-col items-end gap-0.5">
                        <span className="line-through text-gray-500">
                          {formatStayMoney(accommodationPriceDetail.gross)}
                        </span>
                        <span>
                          {formatStayMoney(accommodationPriceDetail.net)}
                        </span>
                      </div>
                    ) : (
                      <span>
                        {formatStayMoney(priceLock.lines.accommodation)}
                      </span>
                    )}
                  </div>
                </div>
                {!isResidencyStay &&
                  accommodationPriceDetail?.showBenefitCaption && (
                    <div className="flex flex-col items-end gap-0.5 text-xs text-gray-600">
                      {priceLock.appliedCredits.val > 0 && (
                        <span>
                          {t('stay_create_accommodation_benefit_credits', {
                            amount: `${formatModalTwoDecimals(
                              priceLock.appliedCredits.val,
                            )} ${priceLock.appliedCredits.cur}`,
                          })}
                        </span>
                      )}
                      {priceLock.appliedTokens.val > 0 && (
                        <span>
                          {t('stay_create_accommodation_benefit_tokens', {
                            amount: `${formatModalTwoDecimals(
                              priceLock.appliedTokens.val,
                            )} ${priceLock.appliedTokens.cur}`,
                          })}
                        </span>
                      )}
                    </div>
                  )}
                <StayAccommodationDiscountSummary priceLock={priceLock} />
              </div>
              {priceLock.lines.utility.val > 0 && (
                <Row
                  label={t('stay_create_line_utility')}
                  value={formatStayMoney(priceLock.lines.utility)}
                />
              )}
              {priceLock.lines.food.val > 0 && (
                <Row
                  label={t('stay_create_line_food')}
                  value={formatStayMoney(priceLock.lines.food)}
                />
              )}
              {priceLock.lines.event.val > 0 && (
                <div className="flex flex-col gap-1">
                  <div className="flex justify-between items-baseline gap-2">
                    <span className="text-gray-600">
                      {t('stay_create_line_event')}
                    </span>
                    <div className="text-right text-gray-900">
                      {eventPriceDetail ? (
                        <div className="flex flex-col items-end gap-0.5">
                          <span className="line-through text-gray-500">
                            {formatStayMoney(eventPriceDetail.gross)}
                          </span>
                          <span>{formatStayMoney(eventPriceDetail.net)}</span>
                        </div>
                      ) : (
                        <span>{formatStayMoney(priceLock.lines.event)}</span>
                      )}
                    </div>
                  </div>
                  {eventPriceDetail && (
                    <div className="flex justify-end gap-2 text-xs text-gray-600">
                      <span>
                        {eventPriceDetail.code
                          ? t('ticket_list_discount_with_code', {
                              code: eventPriceDetail.code,
                            })
                          : t('ticket_list_discount')}
                      </span>
                      <span className="text-success">
                        -{formatStayMoney(eventPriceDetail.savings)}
                      </span>
                    </div>
                  )}
                </div>
              )}
              {/* platformFee is carved out of the lines above, not added on top
                  of them — its own row read as an extra charge. */}
              <hr className="my-2 border-gray-200" />
              <Row
                label={t('stay_create_line_subtotal')}
                value={formatStayMoney(priceLock.subtotal)}
              />
              <Row
                bold
                label={t('stay_create_line_total')}
                value={formatStayMoney(priceLock.total)}
              />
              <StayVatSummary priceLock={priceLock} />
              {!isResidencyStay && priceLock.appliedCredits.val > 0 && (
                <Row
                  label={t('stay_create_line_credits_applied')}
                  value={`-${formatModalTwoDecimals(
                    priceLock.appliedCredits.val,
                  )} ${priceLock.appliedCredits.cur}`}
                />
              )}
              {!isResidencyStay && priceLock.appliedTokens.val > 0 && (
                <Row
                  label={t('stay_create_line_tokens_applied')}
                  value={`-${formatModalTwoDecimals(
                    priceLock.appliedTokens.val,
                  )} ${priceLock.appliedTokens.cur}`}
                />
              )}
              {isResidencyStay && (currentStay.tokensStaked?.val ?? 0) > 0 && (
                <Row
                  label={t('stay_create_line_tokens_staked')}
                  value={`${formatModalTwoDecimals(
                    currentStay.tokensStaked?.val ?? 0,
                  )} ${currentStay.tokensStaked?.cur || ''}`}
                />
              )}
              {showTokenCreditPaymentOptions && tokensOwed > 0 && (
                <>
                  <hr className="my-2 border-gray-200" />
                  {accommodationTokenStakePreview &&
                    (currentStay.tokensTarget?.val ?? 0) > 0 &&
                    Math.abs(
                      (currentStay.tokensTarget?.val ?? 0) -
                        accommodationTokenStakePreview.tokenAmount,
                    ) > 0.001 && (
                      <Row
                        label={t('stay_create_line_tokens_booking_target')}
                        value={`${formatModalTwoDecimals(
                          currentStay.tokensTarget?.val ?? 0,
                        )} ${currentStay.tokensTarget?.cur || ''}`}
                      />
                    )}
                  <Row
                    label={t('stay_create_line_tokens_owed')}
                    value={`${formatModalTwoDecimals(tokensOwed)} ${
                      currentStay.tokensTarget?.cur || ''
                    }`}
                  />
                  {accommodationTokenStakePreview &&
                    Math.abs(
                      accommodationTokenStakePreview.tokenAmount - tokensOwed,
                    ) > 0.001 && (
                      <Row
                        label={t('stay_create_line_tokens_accommodation_lock')}
                        value={`${formatModalTwoDecimals(
                          accommodationTokenStakePreview.tokenAmount,
                        )} ${currentStay.tokensTarget?.cur || ''}`}
                      />
                    )}
                </>
              )}
            </div>
          ) : (
            <p className="text-sm text-gray-500">
              {t('stay_create_no_price_lock')}
            </p>
          )}
          <BookingUnitsNote
            numberOfUnits={currentStay.numberOfUnits}
            listingPrivate={listing?.private}
            adults={currentStay.adults}
            childCount={currentStay.children}
            className="text-sm text-gray-600 mt-3"
          />
          {showTokenCreditPaymentOptions && (
            <div className="mt-5 flex flex-col gap-3">
              {showFullTokenCreditControls ? (
                <>
                  {isWeb3Enabled && tokenAccommodationVal > 0 && (
                    <>
                      {isWalletConnected ? (
                        <Button
                          title={
                            isSameDayTokenBooking
                              ? t('stay_create_same_day_tokens_not_supported')
                              : undefined
                          }
                          onClick={() => void handleApplyTokens()}
                          size="small"
                          isFullWidth={false}
                          isEnabled={
                            canUseTokenCreditUiActions &&
                            tokenAmountToApply > 0 &&
                            !isSameDayTokenBooking &&
                            !isCreditsModalOpen &&
                            !isPreparingTokenStake &&
                            !isStaking &&
                            !isVerifyingStake
                          }
                          isLoading={
                            isPreparingTokenStake ||
                            isStaking ||
                            isVerifyingStake
                          }
                          className={`${compactPaymentButtonClass} self-start`}
                        >
                          {t('stay_create_apply_tdf_button')}
                        </Button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => connectWallet?.()}
                          className="text-sm text-accent underline text-left"
                        >
                          {t('stay_create_connect_wallet_link')}
                        </button>
                      )}
                    </>
                  )}
                  {!stayUsesTokens ? (
                    <Button
                      onClick={openCreditsConfirmationModal}
                      title={applyCreditsDisabledExplanation || undefined}
                      variant="secondary"
                      size="small"
                      isFullWidth={false}
                      isEnabled={isApplyCreditsEnabled}
                      isLoading={isApplyingCredits}
                      className={`${compactPaymentButtonClass} self-start ${applyCreditsDisabledExplanation ? 'cursor-help' : ''}`}
                    >
                      {t('stay_create_apply_credits_button')}
                    </Button>
                  ) : (
                    canChangePaymentMethod && (
                      <button
                        type="button"
                        onClick={handleCancelTokenPayment}
                        disabled={
                          isRevertingTokenPayment ||
                          isApplyingCredits ||
                          isStakeModalOpen ||
                          isStaking ||
                          isVerifyingStake
                        }
                        className="text-sm text-accent underline text-left disabled:opacity-50 disabled:cursor-not-allowed"
                      >
                        {isRevertingTokenPayment
                          ? t('stay_create_cancel_token_payment_loading')
                          : t('stay_create_cancel_token_payment_link')}
                      </button>
                    )
                  )}
                </>
              ) : (
                needsTokenStakeCompletion && (
                  <>
                    {isWalletConnected ? (
                      <Button
                        title={
                          isSameDayTokenBooking
                            ? t('stay_create_same_day_tokens_not_supported')
                            : undefined
                        }
                        onClick={handleResumeTokenStake}
                        size="small"
                        isFullWidth={false}
                        isEnabled={
                          !isSameDayTokenBooking &&
                          !isStaking &&
                          !isVerifyingStake
                        }
                        isLoading={isStaking || isVerifyingStake}
                        className={`${compactPaymentButtonClass} self-start`}
                      >
                        {t('stay_create_complete_token_stake_button')}
                      </Button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => connectWallet?.()}
                        className="text-sm text-accent underline text-left"
                      >
                        {t('stay_create_connect_wallet_link')}
                      </button>
                    )}
                  </>
                )
              )}
              {!canUseTokenCreditUiActions && (
                <p className="text-xs text-gray-500">
                  {t('stay_create_payment_method_locked')}
                </p>
              )}
            </div>
          )}
        </BookingSurface>

        <BookingSurface
          as="section"
          tone="elevated"
          padding="lg"
          aria-labelledby="card-heading"
        >
          <Heading id="card-heading" level={2} className="text-lg mb-4">
            {useCardPaymentPrimaryCta && !isMember
              ? t('stay_checkout_cta_card_shortcut_title')
              : showStripeCardInput
                ? t('stay_create_card_title')
                : !isMember
                  ? t('stay_create_request_review_title')
                  : t('stay_create_card_title')}
          </Heading>
          {showStripeCardInput && (
            <AccountingEntityFootnote
              productSlug="accommodations"
              className="-mt-3 mb-4"
            />
          )}
          {useCardPaymentPrimaryCta && !isMember ? (
            <p className="text-sm text-muted-foreground mb-4">
              {t('stay_checkout_cta_card_shortcut_body')}
            </p>
          ) : (
            !isMember &&
            fiatOwed > 0 && (
              <p className="text-sm text-gray-600 mb-4">
                {t('stay_create_request_no_card_hint')}
              </p>
            )
          )}
          {showStripeCardInput && (
            <>
              {showPaymentTabs && (
                <PaymentMethodTabs
                  active={paymentTab}
                  onChange={setPaymentTab}
                  className="mb-4"
                />
              )}
              {/* The card element is hidden, not unmounted, so a typed card
                  number survives a peek at the crypto tab. */}
              <div
                className={
                  showPaymentTabs && paymentTab === 'crypto' ? 'hidden' : ''
                }
              >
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
              {showPaymentTabs && paymentTab === 'crypto' && (
                <p className="text-sm text-gray-600">
                  {t('stay_crypto_tab_intro', {
                    token: cryptoStablecoin,
                    chain: cryptoChain,
                  })}
                </p>
              )}
            </>
          )}

          <Conditions
            wrapperClassName="mt-5"
            cancellationPolicy={cancellationPolicyForConditions}
            visitorsGuide={VISITORS_GUIDE || ''}
            setComply={setHasAcceptedTerms}
          />

          <div className="empty:hidden">
            {actionError && (
              <div className="mt-3">
                <ErrorMessage error={actionError} />
              </div>
            )}
            {/* Friends cannot pick a ticket, so without this the CTA would be
                disabled with nothing on screen explaining why. */}
            {isFriend && !hasValidEventTicket && (
              <div className="mt-3">
                <ErrorMessage error={t('bookings_error_no_ticket_option')} />
              </div>
            )}
          </div>

          <div className="mt-4">
            {isFinalising ? (
              <StayPaymentFinalisingNotice
                stayId={currentStay._id}
                onRefresh={refreshCurrentStay}
              />
            ) : useCardPaymentPrimaryCta && !isMember ? (
              <Button
                isEnabled={
                  hasAcceptedTerms && !isProcessing && hasValidEventTicket
                }
                onClick={() => {
                  const pt =
                    Math.round(
                      Number(currentStay.duration ?? currentStay.adults ?? 0) ||
                        0,
                    ) || 1;
                  void logMetric({
                    event: 'stay-payment-page-navigated',
                    category: 'co-housing',
                    value: 'payment',
                    point: pt,
                    ...stayMetricFields,
                  });
                  router.push(paymentPageUrl);
                }}
                className="min-h-[48px]"
              >
                {t('stay_checkout_cta_card_shortcut_button')}
              </Button>
            ) : showCryptoPayCta ? (
              <StayCryptoPaymentSection
                stay={currentStay}
                onStayUpdated={setCurrentStay}
                isEnabled={
                  hasAcceptedTerms && !isProcessing && hasValidEventTicket
                }
                buttonVariant="primary"
              />
            ) : isMember && fiatOwed > 0 && !cardPaymentReady ? null : (
              <>
                {showStripeCardInput && (
                  <WalletPayButton
                    amount={fiatOwed}
                    label={listing?.name || t('stay_create_card_title')}
                    payerEmail={userEmail}
                    isEnabled={
                      hasAcceptedTerms && !isProcessing && hasValidEventTicket
                    }
                    hasCardFallback={false}
                    className="mb-3"
                    onPaymentMethod={handleWalletPayment}
                    onError={setActionError}
                  />
                )}
                <Button
                  isEnabled={
                    hasAcceptedTerms &&
                    !isProcessing &&
                    hasValidEventTicket &&
                    (!showStripeCardInput || isCardComplete)
                  }
                  isLoading={isProcessing}
                  onClick={() => handleConfirmAndPay()}
                  className="min-h-[48px]"
                >
                  {!isMember
                    ? t('buttons_booking_request')
                    : isFree
                      ? t('stay_create_confirm_button')
                      : t('stay_create_confirm_and_pay_button')}
                </Button>
              </>
            )}
            {isFriendsBookingOwner && (
              <div className="mt-3 flex flex-col gap-2">
                <Button
                  variant="secondary"
                  isEnabled={
                    hasAcceptedTerms &&
                    !isProcessing &&
                    !isInvitingFriends &&
                    !friendsInvite
                  }
                  isLoading={isInvitingFriends}
                  onClick={handleSendToFriends}
                  className="min-h-[48px]"
                >
                  {t('friends_booking_send_to_friend_summary')}
                </Button>
                {friendsInvite && (
                  <p role="status" className="text-sm text-green-700">
                    {t('friends_booking_checkout_sent')}
                  </p>
                )}
                {!!friendsInvite?.invalidEmails?.length && (
                  <p className="text-sm text-amber-700">
                    {t('friends_booking_invalid_emails_skipped', {
                      emails: friendsInvite.invalidEmails.join(', '),
                    })}
                  </p>
                )}
              </div>
            )}
          </div>
        </BookingSurface>
      </div>
      {isCreditsModalOpen && showTokenCreditPaymentOptions && (
        <Modal
          closeModal={closeCreditsModal}
          className="sm:max-w-xl md:w-[560px]"
        >
          <div className="flex flex-col gap-4">
            <Heading level={2} className="text-xl pr-10">
              {t('stay_create_credits_modal_title')}
            </Heading>
            <p className="text-sm text-gray-700">
              {t('stay_create_credits_modal_description')}
            </p>
            <p className="text-sm font-semibold text-system-error">
              {t('stay_create_credits_modal_warning')}
            </p>
            <div className="rounded-xl border border-gray-200 bg-gray-50 p-3 text-sm space-y-2">
              <p>
                {t('stay_create_credits_modal_amount', {
                  amount: formatModalTwoDecimals(creditsAmountToApply),
                })}
              </p>
              <p className="text-gray-600">
                {t('stay_create_credits_modal_balance', {
                  balance: formatModalTwoDecimals(creditsBalance ?? 0),
                })}
              </p>
              {tokenAccommodationVal > 0 && (
                <p className="text-gray-700">
                  {isFullCreditsForAccommodation
                    ? t('stay_create_credits_modal_scope_full')
                    : t('stay_create_credits_modal_scope_partial')}
                </p>
              )}
            </div>
            <StayQuoteFiatDiscountPreview
              stay={currentStay}
              appliedCredits={creditsAmountToApply}
            />
            {creditsModalError && <ErrorMessage error={creditsModalError} />}
            <div className="flex flex-col sm:flex-row gap-3 sm:justify-end">
              <Button
                variant="secondary"
                size="small"
                isFullWidth={false}
                onClick={closeCreditsModal}
                isEnabled={!isApplyingCredits}
                className={`${compactPaymentButtonClass} min-h-[40px]`}
              >
                {t('buttons_cancel')}
              </Button>
              <Button
                size="small"
                isFullWidth={false}
                onClick={() => void confirmApplyCredits()}
                isEnabled={!isApplyingCredits}
                isLoading={isApplyingCredits}
                className={`${compactPaymentButtonClass} min-h-[40px]`}
              >
                {t('stay_create_credits_modal_confirm')}
              </Button>
            </div>
          </div>
        </Modal>
      )}
      {isStakeModalOpen && showTokenCreditPaymentOptions && (
        <Modal
          closeModal={closeStakeModal}
          className="sm:max-w-xl md:w-[560px]"
        >
          <div className="flex flex-col gap-4">
            <Heading level={2} className="text-xl pr-10">
              {t('stay_create_stake_modal_title')}
            </Heading>
            <p className="text-sm text-gray-700">
              {t('stay_create_stake_modal_description')}
            </p>
            <p className="text-sm font-semibold text-system-error">
              {t('stay_create_stake_modal_warning')}
            </p>
            {stakePlan && (
              <StayTokenStakeAmountSummary
                priceLock={currentStay.priceLock}
                stakePlan={stakePlan}
                tokensOwed={tokensOwed}
              />
            )}
            <StayQuoteFiatDiscountPreview
              stay={currentStay}
              appliedTokens={stakePlan?.tokenAmount}
            />
            <div className="rounded-xl border border-gray-200 p-3 text-sm">
              <p className="font-semibold text-gray-900 mb-2">
                {t('wallet_connected_title')}
              </p>
              <p className="text-gray-700">
                {tokenExplorerUrl ? (
                  <a
                    href={tokenExplorerUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="underline text-accent"
                  >
                    {t('wallet_tdf_available')}
                  </a>
                ) : (
                  t('wallet_tdf_available')
                )}
                : {formatTokenAmount(Number(tokenBalanceAvailable || 0))}
              </p>
              <p className="text-gray-700">
                {t('wallet_celo')}:{' '}
                {formatModalTwoDecimals(displayedNativeCeloBalance)}
              </p>
              {tokenContractAddress && (
                <p className="text-xs text-gray-500 break-all mt-1">
                  {tokenContractAddress}
                </p>
              )}
            </div>
            {isLowCeloForStake && (
              <p className="text-sm text-system-error">
                {t('insufficient_celo_for_gas')}
              </p>
            )}
            {skippedStakeNightsNotice && (
              <Information>{skippedStakeNightsNotice}</Information>
            )}
            <StayTokenStakeBatchProgress {...stakingProgress} />
            {hasStakeConflict ? (
              <StayTokenStakeConflictNotice
                stay={currentStay}
                onPayInFiat={
                  canChangePaymentMethod
                    ? () => void payStakeConflictInFiat()
                    : undefined
                }
                isSwitchingToFiat={isRevertingTokenPayment}
              />
            ) : (
              stakeModalError && <ErrorMessage error={stakeModalError} />
            )}
            <div className="flex flex-col sm:flex-row gap-3 sm:justify-end">
              <Button
                variant="secondary"
                size="small"
                isFullWidth={false}
                onClick={closeStakeModal}
                isEnabled={!isStaking && !isVerifyingStake}
                className={`${compactPaymentButtonClass} min-h-[40px]`}
              >
                {t('buttons_cancel')}
              </Button>
              <Button
                size="small"
                isFullWidth={false}
                onClick={handleStakeTokens}
                isEnabled={
                  !hasStakeConflict &&
                  !isLowCeloForStake &&
                  !isStaking &&
                  !isVerifyingStake
                }
                isLoading={isStaking || isVerifyingStake}
                className={`${compactPaymentButtonClass} min-h-[40px]`}
              >
                {stakeModalError && stakingProgress.completedNights > 0
                  ? t('stay_create_stake_batch_resume')
                  : t('stay_create_stake_modal_confirm')}
              </Button>
            </div>
          </div>
        </Modal>
      )}
    </main>
  );
};

interface RowProps {
  label: string;
  value: string;
  bold?: boolean;
}

const Row = ({ label, value, bold }: RowProps) => (
  <div className="flex justify-between items-baseline">
    <span className={bold ? 'font-semibold text-gray-900' : 'text-gray-600'}>
      {label}
    </span>
    <span
      className={
        bold ? 'font-semibold text-gray-900 text-base' : 'text-gray-900'
      }
    >
      {value}
    </span>
  </div>
);

StayCheckoutPage.getInitialProps = async (_context: NextPageContext) => {
  try {
    const foodRes = await fetchFoodOptions().catch(() => null);
    const bookingSettings = config.booking as BookingSettings;
    const generalConfig = (config.general || null) as GeneralConfig | null;
    const volunteerConfig = (config.volunteering ||
      null) as VolunteerConfig | null;
    const foodOptions = foodRes ?? null;
    return {
      bookingSettings,
      generalConfig,
      volunteerConfig,
      foodOptions,
    };
  } catch (err) {
    return {
      error: parseMessageFromError(err),
      bookingSettings: null,
      generalConfig: null,
      volunteerConfig: null,
      foodOptions: null,
    };
  }
};

export default StayCheckoutPage;
