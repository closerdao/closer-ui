import { Charge } from '../../types/booking';
import { UpcomingVisit, UserHome } from '../../types/userPlaces';
import type { SignupInput } from '../../utils/auth';

export interface UserLink {
  name: string;
  url: string;
  _id?: string;
}

export interface Vouched {
  vouchedBy: string;
  vouchedAt: Date;
  message?: string;
}
export type Report = {
  reportedBy: string;
  reportedAt: Date;
  report: { reason: string; unsafe: boolean };
};

export type User = {
  vouched?: Vouched[];
  reports?: Report[];
  reportedBy?: string[];
  message?: string;
  tagline?: string;
  about?: string;
  stats: any;
  screenname: string;
  timezone: string;
  slug: string;
  email: string;
  phone: string;
  walletAddress: string;
  nonce: string;
  email_verified: boolean;
  /** Optional: only present once the backend has confirmed a number. */
  phone_verified?: boolean;
  kycPassed: boolean;
  photo: string;
  lastactive: string;
  lastlogin: string;
  roles: string[];
  viewChannels: string[];
  manageChannels: string[];
  preferences: {
    diet?: string | string[];
    sharedAccomodation?: string;
    superpower?: string;
    skills?: string[];
    dream?: string;
    needs?: string;
    moreInfo?: string;
  };
  location: {
    name: string;
    name_long: string;
    iso_code: string;
    source: string;
    timezone: string;
    coordinates: number[];
    type: string;
  };
  type: string;
  settings: {
    newsletter_weekly: boolean;
    push_notifications_enabled?: boolean;
    /**
     * When false, Near you is hidden and the user must be excluded from
     * GET /users/nearby. Undefined means enabled (default on).
     */
    nearby_members_enabled?: boolean;
    push_subscription?: {
      endpoint: string;
      keys: { p256dh: string; auth: string };
    } | null;
    social?: Record<string, string>;
    /** Quests claimed on /token/onboarding, by quest id. */
    token_onboarding_progress?: { completed: string[] };
    homes?: UserHome[];
    upcomingVisits?: UpcomingVisit[];
  };
  links: UserLink[];
  visibleBy: string[];
  createdBy: string;
  updated: string;
  created: string;
  attributes: string[];
  managedBy: string[];
  _id: string;
  /** Id of the user who referred this one, set at signup or when applying for citizenship. */
  referredBy?: string;
  citizenship?: {
    createdAt?: Date;
    appliedAt?: Date;
    status?: 'pending-payment' | 'cancelled' | 'paid' | 'completed';
    iban?: string;
    why?: string;
    tokensToFinance?: number;
    totalToPayInFiat?: number;
    monthlyPaymentAmount?: number;
    charges: Charge[];
    downPaymentAmount?: number;
  };
  subscription: {
    plan: string;
    tier: string;
    createdAt?: Date;
    paidAt?: Date;
    validUntil?: Date;
    cancelledAt?: Date;
    status?: 'past_due' | 'unpaid';
    priceId: string;
    subscriptionId?: string;
    monthlyPrice: { val: number; cur: string };
    monthlyCredits: number;
    stripeCustomerEmail: string;
    introClaimedAt?: Date;
  };
  presence?: number;
  tokensBought?: number;
  volunteeringPresence?: number;
  isVoter?: boolean;
  socialShare?: boolean;
  referrals?: number;
  actions?: any;
  affiliate?: Date;
  /** Written by POST /affiliates/apply; reviewed from /dashboard/affiliate. */
  affiliateApplication?: {
    reason?: string;
    status?: 'pending' | 'approved' | 'removed';
    appliedAt?: string;
    reviewedBy?: string;
    reviewedAt?: string;
    [field: string]: unknown;
  };
  kycData?: {
    IP: string;
    dateRecorded: Date;
    legalName: string;
    TIN: string;
    address1: string;
    postalCode: string;
    city: string;
    state: string;
    country: string;
  };
};

export type AuthenticationContext = {
  isAuthenticated: boolean;
  user: User | null;
  login: ({
    email,
    password,
    isGoogle,
    idToken,
    turnstileToken,
  }: {
    email: string;
    password?: string;
    isGoogle?: boolean;
    idToken?: string | undefined;
    turnstileToken?: string | null;
  }) => Promise<void>;
  setAuthentification: (
    user: User | null | undefined,
    accessToken: string,
    refreshToken?: string,
  ) => void;
  isLoading: boolean;
  logout: () => void;
  error: string | null;
  signup: (
    data: SignupInput,
    options?: { turnstileToken?: string | null },
  ) => Promise<
    { result: 'signup'; userId: string } | { result: null; error?: string }
  >;
  completeRegistration: (
    signup_token: string,
    data: unknown,
    onSuccess: (result: { claimedVillages: string[] }) => void,
  ) => Promise<User | undefined>;
  updatePassword: (
    reset_token: string,
    password: string,
    onSuccess: (status: string) => void,
  ) => Promise<void>;
  setUser: (user: User | null) => void;
  setError: (msg: string | null) => void;
  loadUserFromCookies: () => Promise<void>;
  refetchUser: () => Promise<void>;
  hasSignedUp: boolean;
  isGoogleLoading: boolean;
  authGoogle: (options?: {
    turnstileToken?: string | null;
    emailConsent?: boolean;
  }) => Promise<{ result: string | null }>;
};
