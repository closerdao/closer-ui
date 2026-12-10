import { VolunteerInfo } from './booking';
import type { AccommodationDiscount } from './durationDiscount';

export type StayStatus =
  | 'open'
  | 'draft'
  | 'pending'
  | 'confirmed'
  | 'pending-payment'
  | 'pending-refund'
  | 'paid'
  | 'cancelled'
  | 'rejected'
  | 'tokens-staked'
  | 'credits-paid'
  | 'checked-in'
  | 'checked-out';

export type StayPaymentMethod =
  | 'fiat'
  | 'partial-credits'
  | 'full-credits'
  | 'partial-tokens'
  | 'full-tokens';

export type StayMoney = {
  val: number;
  cur: string;
};

export type StayVatLine = {
  line: 'accommodation' | 'utility' | 'food' | 'event' | 'adjustment';
  /** VAT rate as a fraction (0.23 = 23%). */
  rate: number;
  /** VAT included in the line's gross amount. */
  amount: StayMoney;
};

export type PriceLockLines = {
  accommodation: StayMoney;
  accommodationGross: StayMoney;
  accommodationDiscount?: StayMoney;
  accommodationDiscounted?: StayMoney;
  food: StayMoney;
  utility: StayMoney;
  event: StayMoney;
  eventToken?: StayMoney;
  /** Host waiver (< 0) or surcharge (> 0); `requested` is what the host asked for before the zero floor. */
  adjustment?: StayMoney & {
    requested: number;
    vatLine?: string;
    unstakedNights?: UnstakedNights;
  };
};

/** Token nights that started before being staked, moved to fiat; owed unless the host waived them. */
export type UnstakedNights = StayMoney & {
  nights: number[][];
  tokens: StayMoney;
  waived: boolean;
};

export type UnstakedNightsDecision = 'waive' | 'owe';

export type StayTokenStakeSegment = {
  bookingNights: number[][];
  pricePerNightWei: string;
};

export type StayTokenStakeSubmission = StayTokenStakeSegment & {
  stakedNightCountAfter: number;
};

export type StayTokenStakePlan = {
  segments: StayTokenStakeSegment[];
  totalWei: string;
  decimals: number;
  displayDecimals: number;
  bookingNights: number[][];
  tokenAmount: number;
};

export type AccommodationRailPricing = {
  gross: StayMoney;
  discountAmount: StayMoney;
  discounted: StayMoney;
  effectivePerNight: StayMoney;
  grossWei?: string;
  discountedWei?: string;
  effectivePerNightWei?: string;
  decimals?: number;
};

export type BackendTokenStakePlanSegment = {
  dates: number[][];
  pricePerNightWei: string;
};

export type BackendTokenStakePlan = {
  segments?: BackendTokenStakePlanSegment[];
  dates: number[][];
  // Only a plan whose segments share one rate carries a flat nightly price.
  pricePerNightWei?: string;
  totalWei?: string;
  total: StayMoney;
  decimals: number;
  displayDecimals: number;
};

export type PriceLock = {
  lines: PriceLockLines;
  subtotal: StayMoney;
  vat: StayMoney;
  /** Absent on price locks written before per-line VAT was stored. */
  vatBreakdown?: StayVatLine[];
  platformFee: StayMoney;
  affiliateFee: StayMoney;
  total: StayMoney;
  dailyRentalFiat: StayMoney;
  dailyRentalToken: StayMoney;
  appliedCredits: StayMoney;
  appliedTokens: StayMoney;
  rentalToken?: StayMoney;
  durationDiscount?: AccommodationDiscount['duration'];
  accommodationDiscount?: AccommodationDiscount;
  accommodationPricing?: {
    fiat: AccommodationRailPricing;
    token: AccommodationRailPricing;
    credits: AccommodationRailPricing;
  };
  tokenStakePlan?: BackendTokenStakePlan;
  currency: string;
  lockedAt: string;
};

/** Body of `POST /stays/:id/modification`. Every field is optional; the server
 * infers the modification type from what moved. */
export type StayModificationRequest = {
  start?: string;
  end?: string;
  listingId?: string;
  adults?: number;
  children?: number;
  infants?: number;
  pets?: number;
  /** Sent only by a host changing someone else's stay. */
  reason?: string;
};

/** What `POST /stays/:id/modification/confirm` reports back about the money it
 * gave back. `stripe.status` is 'noop' when nothing was paid by card. */
export type StayModificationRefund = {
  fractionToRefund?: number;
  refundVal?: number;
  breakdown?: {
    accommodation?: number;
    utility?: number;
    food?: number;
    event?: number;
  };
  stripe?: {
    status?: string;
    reason?: string;
    refundedVal?: number;
    refundId?: string;
    error?: string;
  } | null;
};

export type PendingModificationStatus =
  | 'pending-payment'
  | 'pending-approval'
  | 'settling'
  | 'expired';

export type PendingModificationType =
  | 'dates'
  | 'upgrade'
  | 'guests'
  | 'shorten';

/** One priced stretch of the proposed stay. `dates` is the token stake plan's
 * `[year, dayOfYear]` shape, so the stake helpers read a quote like a plan. */
export type PendingModificationSegment = {
  dates?: [number, number][];
  tier?: 'daily' | 'weekly' | 'monthly';
  pricePerNightWei?: string;
};

export type PendingModificationQuote = {
  fiatDelta: number;
  currency: string;
  tokensDelta?: number;
  creditsDelta?: number;
  marginalPricePerNightWei?: string;
  segments?: PendingModificationSegment[];
  priceLockPreview?: PriceLock;
};

export type PendingModificationOverrides = {
  start?: string;
  end?: string;
  duration?: number;
  listing?: string;
  adults?: number;
  children?: number;
  infants?: number;
  pets?: number;
};

/** The held quote for a proposed change. The confirmed stay is untouched while
 * it exists; `POST /stays/:id/modification/confirm` applies it, or, when the
 * guest owes card money or tokens for it, the checkout payment or stake does. */
export type PendingModification = {
  id: string;
  type: PendingModificationType;
  status: PendingModificationStatus;
  requestedBy?: string;
  requestedAt: string;
  /** Null on an approval request, which waits for a human rather than expiring. */
  expiresAt?: string | null;
  requiresHostApproval?: boolean;
  overrides: PendingModificationOverrides;
  quote: PendingModificationQuote;
  /** Set once `/token-stake` verified the stake for the changed stay. */
  stake?: { lockedStakeVal: number; verifiedAt: string } | null;
};

/** The API stores a list; URLs and older code pass a comma-separated string. */
export type StayFriendEmails = string | string[];

/** Every query param /stay/create reads; each needs a STAY_CREATE_BACK_PARAMS entry. */
export type StayCreateQueryKey =
  | 'start'
  | 'end'
  | 'adults'
  | 'children'
  | 'kids'
  | 'infants'
  | 'pets'
  | 'listingId'
  | 'bookingType'
  | 'eventId'
  | 'ticketOption'
  | 'ticketOnly'
  | 'discountCode'
  | 'projectId'
  | 'isTeamBooking'
  | 'isFriendsBooking'
  | 'friendEmails';

export type StayCreateQuery = Partial<
  Record<StayCreateQueryKey, string | string[]>
>;

export type StayCreateBackParam =
  | { carried: true }
  | { carried: false; reason: string };

export type Stay = {
  _id: string;
  status: StayStatus;
  /** Absent on day tickets, which grant event access rather than a space. */
  listing?: string | null;
  start: string;
  end: string;
  duration: number;
  adults: number;
  children: number;
  infants: number;
  pets: number;
  isHourlyBooking?: boolean;
  isDayTicket?: boolean;
  isFriendsBooking?: boolean;
  isTeamBooking?: boolean;
  friendEmails?: StayFriendEmails;
  eventId?: string;
  volunteerId?: string;
  volunteerInfo?: VolunteerInfo;
  ticketOption?: { name?: string } | null;
  /** PATCH options writes a bare code; the stay comes back carrying the whole
   * matched discount, so both shapes have to be read. */
  eventDiscount?: string | { code?: string } | null;
  foodOption?: string;
  foodOptionId?: string | null;
  doesNeedPickup?: boolean;
  doesNeedSeparateBeds?: boolean;
  parentBookingId?: string | null;
  message?: string;
  about?: string;
  gift?: string;
  roomOrBedNumbers?: number[];
  createdBy: string;
  /** Co-guests sharing the stay. Read-only through PATCH; see addStayGuest. */
  guests?: string[];
  created: string;
  updated: string;
  useTokens?: boolean;

  priceLock?: PriceLock;
  rentalToken?: StayMoney;
  fiatTarget?: StayMoney;
  creditsTarget?: StayMoney;
  tokensTarget?: StayMoney;
  /**
   * Set when a volunteer season reserved this stay (`POST /residencies/apply`).
   * Its dates and room are the agreement's frozen program: extend, shorten,
   * upgrade and guest changes are refused server-side, and `tokensTarget` /
   * `fiatTarget` are the only figures owed — never the price lock.
   */
  residencyAgreementId?: string | null;
  fiatPaid?: StayMoney;
  creditsPaid?: StayMoney;
  tokensStaked?: StayMoney;
  appliedCredits?: StayMoney;
  appliedTokens?: StayMoney;

  pendingModification?: PendingModification | null;
  checkedIn?: string;
  checkedOut?: string;
  numberOfUnits?: number;

  paymentDelta?: {
    fiat?: StayMoney;
    credits?: StayMoney;
    token?: StayMoney;
  } | null;
};

export type {
  AccommodationDiscount,
  StaySearchResponse,
} from './durationDiscount';

export type StayCheckoutResponse = {
  paymentIntent: {
    id: string;
    status: 'requires_action' | 'requires_confirmation' | 'succeeded' | string;
    client_secret?: string;
  } | null;
  fiatAmount: number;
  tokensAmount: number;
  creditsSpent: number;
  needsTokenStake: boolean;
  settled?: boolean;
};

export type StayQuoteResponse = {
  priceLock: PriceLock;
  currentTotal: StayMoney;
  delta: { fiat: StayMoney };
};

/** Step 1 of POST /stays/:id/token-payment (empty body): the transfer quote.
 * fiatAmount already excludes accommodation covered by staked tokens and
 * anything paid on other rails. */
export type StayTokenPaymentQuote = {
  fiatAmount: number;
  currency: string;
  chainId: number;
  treasuryAddress: string;
  stablecoinSymbol: string;
  stablecoinAddresses: string[];
};

/** Step 2 of POST /stays/:id/token-payment ({ txHash }). */
export type StayTokenPaymentConfirmResponse = {
  booking: Stay;
  verified: boolean;
};

export type BookAgainParams = {
  listingId?: string | null;
  adults?: number | null;
  children?: number | null;
  infants?: number | null;
  pets?: number | null;
};

export type StayEditDateBounds = {
  minExtendDate: string;
  minShortenDate: string;
  maxShortenDate: string;
  canShorten: boolean;
};

export type StayDateEditPlanParams = {
  timeZone: string | undefined;
  start: string | Date | null | undefined;
  end: string | Date | null | undefined;
  pendingStartDay: string;
  pendingEndDay: string;
};

export type StayDateEditPlan = {
  hasArrivalChange: boolean;
  endChange: 'none' | 'extend' | 'shorten';
};

/** One booking.hostChangeLog entry as GET /stays/:id/changes returns it. */
export type HostChangeEntry = {
  at: string;
  by: { _id: string; screenname: string | null };
  action: string;
  before?: Record<string, unknown>;
  after?: Record<string, unknown>;
  reason?: string;
};

/** One booking.cryptoPaymentClaims entry: a stablecoin transfer the guest reported; `reason` is the host's, shown to the guest. */
export type CryptoPaymentClaim = {
  txHash?: string | null;
  status?: 'pending' | 'approved' | 'rejected' | null;
  submittedBy?: string | null;
  submittedAt?: string | null;
  receivedAmount?: number | null;
  owedAmount?: number | null;
  exactMatch?: boolean | null;
  sender?: string | null;
  senderIsGuestWallet?: boolean | null;
  blockTime?: string | null;
  decidedAt?: string | null;
  reason?: string | null;
  claimedElsewhere?: boolean | null;
};

/** booking.hostNote: hosts' coordination line, never in a guest payload. Legacy notes carry no author or time. */
export type HostNote = {
  text: string;
  updatedBy: string | null;
  updatedAt: string | null;
};

/** One PaymentIntent from GET /stays/:id/admin/stripe-intents and what settling it would do. */
export type StayStripeIntent = {
  id: string;
  status: string;
  amount: StayMoney;
  created: string;
  action: 'settle' | 'none';
  reason:
    | 'already_settled'
    | 'used_elsewhere'
    | 'intent_not_succeeded'
    | 'not_stay_checkout_intent'
    | 'intent_refunded'
    | null;
};

export type HostChangesPage = {
  total: number;
  page: number;
  limit: number;
  entries: HostChangeEntry[];
};

/** GET /stays/host/auto-cancel-exempt: a confirmed stay plus the change-log entry that exempts it. */
/** Stays Stripe charged whose paid Charge is not recorded yet (closer-api#681). */
export type ChargedAwaitingSettlement = { count: number };

export type AutoCancelExemptStay = Stay & {
  autoCancelExemption: {
    action: string;
    at: string;
    by: string;
    reason?: string;
  };
};

export type TokenCreditAwardStay = Stay & {
  tokenCreditAwards: {
    at: string;
    amount: number;
    currency: string;
    nights: number;
    reason: string;
  }[];
};
