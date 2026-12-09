import dayjs from 'dayjs';

import { CURRENCIES } from '../../constants';
import { CloserCurrencies } from '../../types';
import { PaymentType } from '../../types/booking';
import {
  buildBookAgainHref,
  canEditStayGuestNote,
  canSeeAllBookings,
  getAccommodationTotal,
  getBookingAnswers,
  getBookingPaymentType,
  getBookingTokenCurrency,
  getDateStringWithoutTimezone,
  getDisplayTotalFromComponents,
  getFiatTotal,
  getFoodTotal,
  getLocalTimeAvailability,
  getPaymentDelta,
  getPaymentType,
  getResidualFiatAfterFullTokenStake,
  getUtilityTotal,
  hasOnChainAccommodationStake,
  hasStayEnded,
  isFullAccommodationCoveredByTokens,
  isStayCheckedIn,
  isStayCheckedOut,
  isUnsyncedOnChainTokenStakeError,
  resolveCheckoutFiatTotal,
  resolveTokensStakedVal,
  userCanCreateTeamBooking,
} from '../booking.helpers';

describe('isStayCheckedIn / isStayCheckedOut', () => {
  it('reads the arrival state off the dates, not the payment status', () => {
    const arrived = { status: 'paid', checkedIn: '2026-08-20T12:00:00.000Z' };

    expect(isStayCheckedIn(arrived)).toBe(true);
    expect(isStayCheckedOut(arrived)).toBe(false);
  });

  it('treats a paid stay without a check-in date as not yet arrived', () => {
    expect(isStayCheckedIn({ status: 'paid' })).toBe(false);
    expect(isStayCheckedOut({ status: 'paid' })).toBe(false);
  });

  it('reports a departure once checkedOut is set', () => {
    const left = {
      status: 'paid',
      checkedIn: '2026-08-20T12:00:00.000Z',
      checkedOut: '2026-08-24T09:00:00.000Z',
    };

    expect(isStayCheckedIn(left)).toBe(true);
    expect(isStayCheckedOut(left)).toBe(true);
  });

  it('falls back to the legacy statuses when the dates are missing', () => {
    expect(isStayCheckedIn({ status: 'checked-in' })).toBe(true);
    expect(isStayCheckedOut({ status: 'checked-in' })).toBe(false);
    expect(isStayCheckedIn({ status: 'checked-out' })).toBe(true);
    expect(isStayCheckedOut({ status: 'checked-out' })).toBe(true);
  });

  it('handles a missing stay', () => {
    expect(isStayCheckedIn(undefined)).toBe(false);
    expect(isStayCheckedOut(null)).toBe(false);
  });
});

describe('getBookingAnswers', () => {
  it('pairs each question label with its answer', () => {
    expect(
      getBookingAnswers([
        { 'Why are you coming?': 'to rest' },
        { 'Dietary needs': 'vegan' },
      ]),
    ).toEqual([
      { question: 'Why are you coming?', answer: 'to rest' },
      { question: 'Dietary needs', answer: 'vegan' },
    ]);
  });

  it('drops unanswered and blank questions', () => {
    expect(
      getBookingAnswers([
        { 'Why are you coming?': '' },
        { 'Dietary needs': '   ' },
        { Allergies: 'none' },
      ]),
    ).toEqual([{ question: 'Allergies', answer: 'none' }]);
  });

  it('returns an empty list for missing or malformed fields', () => {
    expect(getBookingAnswers(undefined)).toEqual([]);
    expect(getBookingAnswers(null)).toEqual([]);
    expect(getBookingAnswers([])).toEqual([]);
    expect(getBookingAnswers([{}] as any)).toEqual([]);
    expect(getBookingAnswers([{ Question: 42 }] as any)).toEqual([]);
  });
});

describe('userCanCreateTeamBooking', () => {
  it('returns true for staff roles that may create team bookings', () => {
    expect(userCanCreateTeamBooking(['member', 'space-host'])).toBe(true);
    expect(userCanCreateTeamBooking(['steward'])).toBe(true);
    expect(userCanCreateTeamBooking(['land-manager'])).toBe(true);
    expect(userCanCreateTeamBooking(['team'])).toBe(true);
  });

  it('returns true for admin', () => {
    expect(userCanCreateTeamBooking(['admin'])).toBe(true);
  });

  it('returns false for guests and members without staff roles', () => {
    expect(userCanCreateTeamBooking(undefined)).toBe(false);
    expect(userCanCreateTeamBooking([])).toBe(false);
    expect(userCanCreateTeamBooking(['member'])).toBe(false);
  });
});

describe('getFiatTotal', () => {
  it('returns 0 for team booking', () => {
    expect(
      getFiatTotal({
        isTeamBooking: true,
        eventTotal: 10,
        utilityTotal: 20,
        foodTotal: 15,
        accommodationFiatTotal: 100,
        useTokens: false,
        useCredits: false,
      }),
    ).toBe(0);
  });

  it('excludes accommodation when useTokens is true', () => {
    expect(
      getFiatTotal({
        isTeamBooking: false,
        eventTotal: 0,
        utilityTotal: 10,
        foodTotal: 12,
        accommodationFiatTotal: 60,
        useTokens: true,
        useCredits: false,
      }),
    ).toBe(22);
  });

  it('excludes accommodation when useCredits is true', () => {
    expect(
      getFiatTotal({
        isTeamBooking: false,
        eventTotal: 0,
        utilityTotal: 5,
        foodTotal: 0,
        accommodationFiatTotal: 90,
        useTokens: false,
        useCredits: true,
      }),
    ).toBe(5);
  });

  it('includes all components for fiat-only booking', () => {
    expect(
      getFiatTotal({
        isTeamBooking: false,
        eventTotal: 20,
        utilityTotal: 10,
        foodTotal: 24,
        accommodationFiatTotal: 60,
        useTokens: false,
        useCredits: false,
      }),
    ).toBe(114);
  });
});

describe('getUtilityTotal', () => {
  it('returns 0 when utilityOptionEnabled is false', () => {
    expect(
      getUtilityTotal({
        utilityFiatVal: 5,
        updatedAdults: 2,
        updatedDuration: 3,
        discountRate: 1,
        isTeamBooking: false,
        isUtilityOptionEnabled: false,
      }),
    ).toBe(0);
  });

  it('returns 0 for team booking', () => {
    expect(
      getUtilityTotal({
        utilityFiatVal: 5,
        updatedAdults: 2,
        updatedDuration: 3,
        discountRate: 1,
        isTeamBooking: true,
        isUtilityOptionEnabled: true,
      }),
    ).toBe(0);
  });

  it('returns 0 when utilityFiatVal is undefined', () => {
    expect(
      getUtilityTotal({
        utilityFiatVal: undefined,
        updatedAdults: 2,
        updatedDuration: 3,
        discountRate: 1,
        isTeamBooking: false,
        isUtilityOptionEnabled: true,
      }),
    ).toBe(0);
  });

  it('returns utilityFiatVal * adults * duration * discountRate when enabled', () => {
    expect(
      getUtilityTotal({
        utilityFiatVal: 2,
        updatedAdults: 3,
        updatedDuration: 4,
        discountRate: 0.9,
        isTeamBooking: false,
        isUtilityOptionEnabled: true,
      }),
    ).toBe(2 * 3 * 4 * 0.9);
  });
});

describe('getFoodTotal', () => {
  it('returns 0 when foodOptionEnabled is false', () => {
    expect(
      getFoodTotal({
        isHourlyBooking: false,
        foodPrice: 12,
        durationInDays: 2,
        adults: 2,
        isFoodOptionEnabled: false,
        isTeamMember: false,
      }),
    ).toBe(0);
  });

  it('returns 0 for team member', () => {
    expect(
      getFoodTotal({
        isHourlyBooking: false,
        foodPrice: 12,
        durationInDays: 2,
        adults: 2,
        isFoodOptionEnabled: true,
        isTeamMember: true,
      }),
    ).toBe(0);
  });

  it('returns 0 for hourly booking', () => {
    expect(
      getFoodTotal({
        isHourlyBooking: true,
        foodPrice: 12,
        durationInDays: 2,
        adults: 2,
        isFoodOptionEnabled: true,
        isTeamMember: false,
      }),
    ).toBe(0);
  });

  it('returns 0 when foodPrice is 0', () => {
    expect(
      getFoodTotal({
        isHourlyBooking: false,
        foodPrice: 0,
        durationInDays: 2,
        adults: 2,
        isFoodOptionEnabled: true,
        isTeamMember: false,
      }),
    ).toBe(0);
  });

  it('returns foodPrice * adults * durationInDays when enabled', () => {
    expect(
      getFoodTotal({
        isHourlyBooking: false,
        foodPrice: 12,
        durationInDays: 3,
        adults: 2,
        isFoodOptionEnabled: true,
        isTeamMember: false,
      }),
    ).toBe(72);
  });

  it.each([
    { nights: 3, adults: 1, foodPrice: 12, expected: 36 },
    { nights: 6, adults: 2, foodPrice: 12, expected: 144 },
    { nights: 3, adults: 2, foodPrice: 12, expected: 72 },
    { nights: 10, adults: 1, foodPrice: 12, expected: 120 },
  ])(
    'calculates food cost as foodPrice × $nights nights × $adults adults = $expected',
    ({ nights, adults, foodPrice, expected }) => {
      expect(
        getFoodTotal({
          isHourlyBooking: false,
          foodPrice,
          durationInDays: nights,
          adults,
          isFoodOptionEnabled: true,
          isTeamMember: false,
        }),
      ).toBe(expected);
    },
  );
});

describe('getDisplayTotalFromComponents', () => {
  it('excludes foodFiat when foodOptionEnabled is false', () => {
    const result = getDisplayTotalFromComponents({
      rentalFiat: { val: 60, cur: CloserCurrencies.EUR },
      utilityFiat: { val: 10, cur: CloserCurrencies.EUR },
      foodFiat: { val: 24, cur: CloserCurrencies.EUR },
      foodOptionEnabled: false,
      utilityOptionEnabled: true,
    });
    expect(result.val).toBe(70);
    expect(result.cur).toBe(CloserCurrencies.EUR);
  });

  it('excludes utilityFiat when utilityOptionEnabled is false', () => {
    const result = getDisplayTotalFromComponents({
      rentalFiat: { val: 60, cur: CloserCurrencies.EUR },
      utilityFiat: { val: 10, cur: CloserCurrencies.EUR },
      foodFiat: { val: 24, cur: CloserCurrencies.EUR },
      foodOptionEnabled: true,
      utilityOptionEnabled: false,
    });
    expect(result.val).toBe(84);
  });

  it('uses fallback currency when no component provides cur', () => {
    const result = getDisplayTotalFromComponents({
      fallbackCur: CloserCurrencies.TDF,
      foodOptionEnabled: true,
      utilityOptionEnabled: true,
    });
    expect(result.cur).toBe(CloserCurrencies.TDF);
    expect(result.val).toBe(0);
  });

  it('sums and rounds to 2 decimals', () => {
    const result = getDisplayTotalFromComponents({
      rentalFiat: { val: 30.111, cur: CloserCurrencies.EUR },
      utilityFiat: { val: 5.222, cur: CloserCurrencies.EUR },
      foodFiat: { val: 12.333, cur: CloserCurrencies.EUR },
      foodOptionEnabled: true,
      utilityOptionEnabled: true,
    });
    expect(result.val).toBe(47.67);
  });
});

describe('getAccommodationTotal', () => {
  const baseListing = {
    name: 'Room',
    category: 'room',
    photos: [],
    slug: 'room',
    description: '',
    fiatPrice: { val: 30, cur: CloserCurrencies.EUR },
    tokenPrice: { val: 0.5, cur: CloserCurrencies.TDF },
    rooms: 1,
    beds: 1,
    quantity: 1,
    private: false,
    visibleBy: [],
    createdBy: 'user',
    updated: '',
    created: '',
    attributes: [],
    managedBy: [],
    _id: 'id',
  };

  it('returns 0 when listing is undefined', () => {
    expect(
      getAccommodationTotal({
        listing: undefined,
        useTokens: false,
        useCredits: false,
        adults: 2,
        durationInDaysOrHours: 3,
        discountRate: 1,
        volunteerId: undefined,
        isTeamBooking: false,
      }),
    ).toBe(0);
  });

  it('returns 0 when volunteerId is set', () => {
    expect(
      getAccommodationTotal({
        listing: baseListing as any,
        useTokens: false,
        useCredits: false,
        adults: 2,
        durationInDaysOrHours: 3,
        discountRate: 1,
        volunteerId: 'vol-1',
        isTeamBooking: false,
      }),
    ).toBe(0);
  });

  it('returns 0 for team booking', () => {
    expect(
      getAccommodationTotal({
        listing: baseListing as any,
        useTokens: false,
        useCredits: false,
        adults: 2,
        durationInDaysOrHours: 3,
        discountRate: 1,
        volunteerId: undefined,
        isTeamBooking: true,
      }),
    ).toBe(0);
  });

  it('uses fiatPrice for fiat booking (shared: adults multiplier)', () => {
    expect(
      getAccommodationTotal({
        listing: baseListing as any,
        useTokens: false,
        useCredits: false,
        adults: 2,
        durationInDaysOrHours: 3,
        discountRate: 1,
        volunteerId: undefined,
        isTeamBooking: false,
      }),
    ).toBe(180);
  });

  it('uses tokenPrice when useTokens is true', () => {
    expect(
      getAccommodationTotal({
        listing: baseListing as any,
        useTokens: true,
        useCredits: false,
        adults: 2,
        durationInDaysOrHours: 3,
        discountRate: 1,
        volunteerId: undefined,
        isTeamBooking: false,
      }),
    ).toBe(3);
  });

  it('uses tokenPrice when useCredits is true', () => {
    expect(
      getAccommodationTotal({
        listing: baseListing as any,
        useTokens: false,
        useCredits: true,
        adults: 2,
        durationInDaysOrHours: 3,
        discountRate: 1,
        volunteerId: undefined,
        isTeamBooking: false,
      }),
    ).toBe(3);
  });

  it('uses multiplier 1 for private listing', () => {
    const privateListing = { ...baseListing, private: true };
    expect(
      getAccommodationTotal({
        listing: privateListing as any,
        useTokens: false,
        useCredits: false,
        adults: 3,
        durationInDaysOrHours: 2,
        discountRate: 1,
        volunteerId: undefined,
        isTeamBooking: false,
      }),
    ).toBe(60);
  });

  it('uses hourly price and discountRate 1 when priceDuration is hour', () => {
    const hourlyListing = {
      ...baseListing,
      priceDuration: 'hour',
      fiatHourlyPrice: { val: 10, cur: CloserCurrencies.EUR },
      tokenHourlyPrice: { val: 0.2, cur: CloserCurrencies.TDF },
    };
    expect(
      getAccommodationTotal({
        listing: hourlyListing as any,
        useTokens: false,
        useCredits: false,
        adults: 2,
        durationInDaysOrHours: 4,
        discountRate: 0.8,
        volunteerId: undefined,
        isTeamBooking: false,
      }),
    ).toBe(80);
  });
});

describe('getPaymentType', () => {
  it('returns FIAT when isAdditionalFiatPayment is true', () => {
    expect(
      getPaymentType({
        useCredits: true,
        duration: 5,
        currency: CURRENCIES[0],
        maxNightsToPayWithTokens: 10,
        maxNightsToPayWithCredits: 10,
        isAdditionalFiatPayment: true,
      }),
    ).toBe(PaymentType.FIAT);
  });

  it('returns FIAT for EUR when not useCredits', () => {
    expect(
      getPaymentType({
        useCredits: false,
        duration: 5,
        currency: CURRENCIES[0],
        maxNightsToPayWithTokens: 0,
        maxNightsToPayWithCredits: 3,
      }),
    ).toBe(PaymentType.FIAT);
  });

  it('returns FULL_CREDITS when maxNightsToPayWithCredits >= duration and useCredits', () => {
    expect(
      getPaymentType({
        useCredits: true,
        duration: 5,
        currency: CURRENCIES[0],
        maxNightsToPayWithTokens: 0,
        maxNightsToPayWithCredits: 10,
      }),
    ).toBe(PaymentType.FULL_CREDITS);
  });

  it('returns PARTIAL_CREDITS when maxNightsToPayWithCredits < duration and useCredits', () => {
    expect(
      getPaymentType({
        useCredits: true,
        duration: 10,
        currency: CURRENCIES[0],
        maxNightsToPayWithTokens: 0,
        maxNightsToPayWithCredits: 4,
      }),
    ).toBe(PaymentType.PARTIAL_CREDITS);
  });

  it('returns FULL_TOKENS for token currency when maxNightsToPayWithTokens >= duration', () => {
    expect(
      getPaymentType({
        useCredits: false,
        duration: 5,
        currency: CURRENCIES[1],
        maxNightsToPayWithTokens: 10,
        maxNightsToPayWithCredits: 0,
      }),
    ).toBe(PaymentType.FULL_TOKENS);
  });

  it('returns PARTIAL_TOKENS for token currency when maxNightsToPayWithTokens < duration', () => {
    expect(
      getPaymentType({
        useCredits: false,
        duration: 10,
        currency: CURRENCIES[1],
        maxNightsToPayWithTokens: 4,
        maxNightsToPayWithCredits: 0,
      }),
    ).toBe(PaymentType.PARTIAL_TOKENS);
  });
});

describe('getBookingPaymentType', () => {
  it('returns PARTIAL_CREDITS when useCredits and rentalFiat has value', () => {
    expect(
      getBookingPaymentType({
        useCredits: true,
        useTokens: false,
        rentalFiat: { val: 20, cur: CloserCurrencies.EUR },
      }),
    ).toBe(PaymentType.PARTIAL_CREDITS);
  });

  it('returns FULL_CREDITS when useCredits and no rentalFiat', () => {
    expect(
      getBookingPaymentType({
        useCredits: true,
        useTokens: false,
        rentalFiat: { val: 0, cur: CloserCurrencies.EUR },
      }),
    ).toBe(PaymentType.FULL_CREDITS);
  });

  it('returns FULL_TOKENS when useTokens and no rentalFiat', () => {
    expect(
      getBookingPaymentType({
        useCredits: false,
        useTokens: true,
        rentalFiat: { val: 0, cur: CloserCurrencies.EUR },
      }),
    ).toBe(PaymentType.FULL_TOKENS);
  });

  it('returns PARTIAL_TOKENS when useTokens and rentalFiat has value', () => {
    expect(
      getBookingPaymentType({
        useCredits: false,
        useTokens: true,
        rentalFiat: { val: 30, cur: CloserCurrencies.EUR },
      }),
    ).toBe(PaymentType.PARTIAL_TOKENS);
  });

  it('returns FIAT when neither useCredits nor useTokens', () => {
    expect(
      getBookingPaymentType({
        useCredits: false,
        useTokens: false,
        rentalFiat: { val: 100, cur: CloserCurrencies.EUR },
      }),
    ).toBe(PaymentType.FIAT);
  });
});

describe('getPaymentDelta', () => {
  const rentalToken = { val: 10, cur: CloserCurrencies.TDF };

  it('returns null when fiat-only and delta is zero', () => {
    expect(
      getPaymentDelta(
        100,
        100,
        false,
        false,
        rentalToken,
        0,
        CloserCurrencies.EUR,
      ),
    ).toBeNull();
  });

  it('returns fiat delta only for fiat-only booking when total increased', () => {
    const result = getPaymentDelta(
      100,
      110,
      false,
      false,
      rentalToken,
      0,
      CloserCurrencies.EUR,
    );
    expect(result).not.toBeNull();
    expect(result!.fiat.val).toBe(10);
    expect(result!.fiat.cur).toBe(CloserCurrencies.EUR);
    expect(result!.token.val).toBe(0);
  });

  it('returns fiat delta for fiat-only when total decreased (refund)', () => {
    const result = getPaymentDelta(
      100,
      80,
      false,
      false,
      rentalToken,
      0,
      CloserCurrencies.EUR,
    );
    expect(result).not.toBeNull();
    expect(result!.fiat.val).toBe(-20);
  });

  it('returns token and fiat deltas when useTokens and accommodation delta non-zero', () => {
    const result = getPaymentDelta(
      50,
      55,
      true,
      false,
      rentalToken,
      15,
      CloserCurrencies.EUR,
    );
    expect(result).not.toBeNull();
    expect(result!.token.val).toBe(5);
    expect(result!.credits.val).toBe(0);
    expect(result!.fiat.val).toBe(5);
  });

  it('returns credits and fiat deltas when useCredits and accommodation delta non-zero', () => {
    const result = getPaymentDelta(
      50,
      52,
      false,
      true,
      rentalToken,
      12,
      CloserCurrencies.EUR,
    );
    expect(result).not.toBeNull();
    expect(result!.credits.val).toBe(2);
    expect(result!.token.val).toBe(0);
    expect(result!.fiat.val).toBe(2);
  });

  it('returns null when useTokens and accommodation delta is zero', () => {
    expect(
      getPaymentDelta(
        50,
        50,
        true,
        false,
        rentalToken,
        10,
        CloserCurrencies.EUR,
      ),
    ).toBeNull();
  });
});

describe('getResidualFiatAfterFullTokenStake', () => {
  it('returns utility food and event only for tokens-staked full-token bookings', () => {
    expect(
      getResidualFiatAfterFullTokenStake({
        status: 'tokens-staked',
        rentalFiat: { val: 0, cur: 'EUR' },
        utilityFiat: { val: 24, cur: 'EUR' },
        foodFiat: { val: 12, cur: 'EUR' },
        eventFiat: { val: 5, cur: 'EUR' },
        total: { val: 251, cur: 'EUR' },
      }),
    ).toEqual({ val: 41, cur: CloserCurrencies.EUR });
  });

  it('returns utility food and event when tokens fully cover despite wiped rentalFiat', () => {
    expect(
      getResidualFiatAfterFullTokenStake({
        status: 'tokens-staked',
        rentalFiat: { val: 210, cur: 'EUR' },
        utilityFiat: { val: 24, cur: 'EUR' },
        tokensStaked: { val: 6, cur: 'TDF' },
        duration: 6,
        adults: 1,
        dailyRentalToken: { val: 1 },
        total: { val: 234, cur: 'EUR' },
      }),
    ).toEqual({ val: 24, cur: CloserCurrencies.EUR });
  });

  it('returns null for partial tokens-staked bookings with outstanding rental fiat', () => {
    expect(
      getResidualFiatAfterFullTokenStake({
        status: 'tokens-staked',
        rentalFiat: { val: 105, cur: 'EUR' },
        utilityFiat: { val: 24, cur: 'EUR' },
        tokensStaked: { val: 3, cur: 'TDF' },
        duration: 6,
        adults: 1,
        dailyRentalToken: { val: 1 },
      }),
    ).toBeNull();
  });

  it('returns utility food and event only for credits-paid bookings', () => {
    expect(
      getResidualFiatAfterFullTokenStake({
        status: 'credits-paid',
        useCredits: true,
        rentalFiat: { val: 0, cur: 'EUR' },
        utilityFiat: { val: 24, cur: 'EUR' },
        foodFiat: { val: 0, cur: 'EUR' },
        eventFiat: { val: 10, cur: 'EUR' },
        total: { val: 244, cur: 'EUR' },
      }),
    ).toEqual({ val: 34, cur: CloserCurrencies.EUR });
  });

  it('returns null for partial credits-paid bookings with outstanding rental fiat', () => {
    expect(
      getResidualFiatAfterFullTokenStake({
        status: 'credits-paid',
        useCredits: true,
        rentalFiat: { val: 100, cur: 'EUR' },
        utilityFiat: { val: 24, cur: 'EUR' },
      }),
    ).toBeNull();
  });

  it('returns null for confirmed bookings', () => {
    expect(
      getResidualFiatAfterFullTokenStake({
        status: 'confirmed',
        utilityFiat: { val: 24, cur: 'EUR' },
      }),
    ).toBeNull();
  });

  it('returns utility fiat when tokens-staked and accommodation fully covered', () => {
    expect(
      getResidualFiatAfterFullTokenStake({
        status: 'tokens-staked',
        rentalFiat: { val: 0, cur: 'EUR' },
        utilityFiat: { val: 24, cur: 'EUR' },
        tokensStaked: { val: 6, cur: 'TDF' },
        duration: 6,
        adults: 1,
        dailyRentalToken: { val: 1 },
        total: { val: 24, cur: 'EUR' },
      }),
    ).toEqual({ val: 24, cur: CloserCurrencies.EUR });
  });

  it('returns null for credits-paid when useCredits is false', () => {
    expect(
      getResidualFiatAfterFullTokenStake({
        status: 'credits-paid',
        useCredits: false,
        utilityFiat: { val: 24, cur: 'EUR' },
      }),
    ).toBeNull();
  });

  it('uses numeric tokensStaked to cover wiped rentalFiat after stake', () => {
    expect(
      getResidualFiatAfterFullTokenStake({
        status: 'tokens-staked',
        rentalFiat: { val: 60, cur: 'EUR' },
        utilityFiat: { val: 6, cur: 'EUR' },
        eventFiat: { val: 199, cur: 'EUR' },
        tokensStaked: 0.03,
        duration: 3,
        adults: 1,
        dailyRentalToken: { val: 0.01 },
        total: { val: 265, cur: 'EUR' },
      }),
    ).toEqual({ val: 205, cur: CloserCurrencies.EUR });
  });
});

describe('resolveTokensStakedVal', () => {
  it('prefers tokensStaked field when present', () => {
    expect(
      resolveTokensStakedVal({
        tokensStaked: { val: 6 },
        charges: [
          {
            method: 'tokens',
            status: 'paid',
            lockedStake: { val: 3 },
          },
        ],
      }),
    ).toBe(6);
  });

  it('falls back to paid token charge lockedStake', () => {
    expect(
      resolveTokensStakedVal({
        tokensStaked: undefined,
        charges: [
          {
            method: 'tokens',
            status: 'paid',
            lockedStake: { val: 0.03 },
          },
        ],
        rentalToken: { val: 0.03 },
      }),
    ).toBe(0.03);
  });
});

describe('resolveCheckoutFiatTotal', () => {
  it('prefers positive residual over zero paymentDelta', () => {
    expect(
      resolveCheckoutFiatTotal({
        residualFiatAfterTokenStake: { val: 24, cur: CloserCurrencies.EUR },
        paymentDeltaFiat: { val: 0, cur: 'EUR' },
        total: { val: 234, cur: 'EUR' },
      }),
    ).toEqual({ val: 24, cur: CloserCurrencies.EUR });
  });

  it('falls back to paymentDelta when residual is zero but delta has fiat due', () => {
    expect(
      resolveCheckoutFiatTotal({
        residualFiatAfterTokenStake: { val: 0, cur: CloserCurrencies.EUR },
        paymentDeltaFiat: { val: 24, cur: 'EUR' },
        total: { val: 234, cur: 'EUR' },
      }),
    ).toEqual({ val: 24, cur: CloserCurrencies.EUR });
  });

  it('uses paymentDelta or total when residual is unavailable', () => {
    expect(
      resolveCheckoutFiatTotal({
        residualFiatAfterTokenStake: null,
        paymentDeltaFiat: { val: 60, cur: 'EUR' },
        total: { val: 234, cur: 'EUR' },
      }),
    ).toEqual({ val: 60, cur: CloserCurrencies.EUR });
  });
});

describe('hasOnChainAccommodationStake', () => {
  it('returns true when checkContract reports success', async () => {
    await expect(
      hasOnChainAccommodationStake(async () => ({ success: true })),
    ).resolves.toBe(true);
  });

  it('returns false when checkContract is missing or unsuccessful', async () => {
    await expect(hasOnChainAccommodationStake()).resolves.toBe(false);
    await expect(
      hasOnChainAccommodationStake(async () => ({ success: false })),
    ).resolves.toBe(false);
  });
});

describe('isUnsyncedOnChainTokenStakeError', () => {
  it('matches known unsynced stake messages', () => {
    expect(
      isUnsyncedOnChainTokenStakeError(
        'Your tokens are staked on the blockchain but this booking is not updated yet. Please refresh the page and try again.',
      ),
    ).toBe(true);
  });
});

describe('isFullAccommodationCoveredByTokens', () => {
  it('returns false for partial token stake with outstanding rental fiat', () => {
    expect(
      isFullAccommodationCoveredByTokens({
        rentalFiat: { val: 105, cur: 'EUR' },
        tokensStaked: { val: 3, cur: 'TDF' },
        duration: 6,
        adults: 1,
        dailyRentalToken: { val: 1 },
      }),
    ).toBe(false);
  });

  it('returns true when staked amount covers full formula threshold', () => {
    expect(
      isFullAccommodationCoveredByTokens({
        rentalFiat: { val: 210, cur: 'EUR' },
        tokensStaked: { val: 6, cur: 'TDF' },
        duration: 6,
        adults: 1,
        dailyRentalToken: { val: 1 },
      }),
    ).toBe(true);
  });

  it('returns false for private listing when stake covers one space but guests need two', () => {
    expect(
      isFullAccommodationCoveredByTokens({
        rentalFiat: { val: 210, cur: 'EUR' },
        tokensStaked: { val: 6, cur: 'TDF' },
        duration: 6,
        adults: 3,
        dailyRentalToken: { val: 1 },
        listingPrivate: true,
        listingBeds: 2,
      }),
    ).toBe(false);
  });
});

describe('getBookingTokenCurrency', () => {
  it('prefers a configured booking token', () => {
    expect(
      getBookingTokenCurrency(
        { bookingToken: 'ABC' },
        { utilityTokenCur: 'XYZ' },
      ),
    ).toBe('ABC');
  });

  it("falls through a neutral-seeded '' bookingToken to the configured utility token", () => {
    expect(
      getBookingTokenCurrency({ bookingToken: '' }, { utilityTokenCur: 'XYZ' }),
    ).toBe('XYZ');
  });

  it('returns empty — never a branded symbol — when nothing is configured', () => {
    expect(getBookingTokenCurrency()).toBe('');
    expect(getBookingTokenCurrency(null, null)).toBe('');
    expect(
      getBookingTokenCurrency({ bookingToken: '' }, { utilityTokenCur: '' }),
    ).toBe('');
  });
});

describe('canEditStayGuestNote', () => {
  const stay = { status: 'paid', createdBy: 'guest-1' };

  it('lets the guest edit their note before check-in', () => {
    expect(canEditStayGuestNote(stay, 'guest-1', false)).toBe(true);
  });

  it('stops the guest at check-in', () => {
    const arrived = { ...stay, checkedIn: '2026-08-20T12:00:00.000Z' };
    expect(canEditStayGuestNote(arrived, 'guest-1', false)).toBe(false);
  });

  it('lets a host edit after check-in', () => {
    const arrived = { ...stay, checkedIn: '2026-08-20T12:00:00.000Z' };
    expect(canEditStayGuestNote(arrived, 'host-1', true)).toBe(true);
  });

  it('refuses anyone else', () => {
    expect(canEditStayGuestNote(stay, 'co-guest-1', false)).toBe(false);
    expect(canEditStayGuestNote(stay, undefined, false)).toBe(false);
  });

  it('refuses a stay the options route will not touch', () => {
    const cancelled = { ...stay, status: 'cancelled' };
    expect(canEditStayGuestNote(cancelled, 'guest-1', false)).toBe(false);
    expect(canEditStayGuestNote(cancelled, 'host-1', true)).toBe(false);
  });
});

describe('hasStayEnded', () => {
  const now = new Date('2026-09-30T10:00:00.000Z');

  it('is true once the check-out day is behind the property day', () => {
    expect(hasStayEnded('Europe/Lisbon', '2026-09-18T11:00:00.000Z', now)).toBe(
      true,
    );
  });

  it('still allows the check-out day itself, so a guest can extend on their last day', () => {
    expect(hasStayEnded('Europe/Lisbon', '2026-09-30T11:00:00.000Z', now)).toBe(
      false,
    );
  });

  it('is false for a future stay', () => {
    expect(hasStayEnded('Europe/Lisbon', '2026-10-15T11:00:00.000Z', now)).toBe(
      false,
    );
  });

  it('reads the day in the property timezone, not UTC', () => {
    const lateEvening = new Date('2026-09-30T23:30:00.000Z');
    expect(
      hasStayEnded('Europe/Lisbon', '2026-09-30T11:00:00.000Z', lateEvening),
    ).toBe(true);
    expect(
      hasStayEnded('America/New_York', '2026-09-30T11:00:00.000Z', lateEvening),
    ).toBe(false);
  });

  it('is false when the end date is missing', () => {
    expect(hasStayEnded('Europe/Lisbon', null, now)).toBe(false);
  });
});

describe('buildBookAgainHref', () => {
  const LISTING_ID = 'l1';

  it('prefills the listing and every non-zero guest count', () => {
    expect(
      buildBookAgainHref({
        listingId: LISTING_ID,
        adults: 2,
        children: 1,
        infants: 0,
        pets: 1,
      }),
    ).toBe(`/stay/create?listingId=${LISTING_ID}&adults=2&children=1&pets=1`);
  });

  it('falls back to one adult and omits a missing listing', () => {
    expect(buildBookAgainHref({ adults: null })).toBe('/stay/create?adults=1');
  });
});

describe('canSeeAllBookings', () => {
  it('lets space-hosts and admins in, as the API does', () => {
    expect(canSeeAllBookings({ roles: ['space-host'] })).toBe(true);
    expect(canSeeAllBookings({ roles: ['admin'] })).toBe(true);
    expect(canSeeAllBookings({ roles: ['member', 'steward'] })).toBe(false);
    expect(canSeeAllBookings(null)).toBe(false);
  });
});

describe('getLocalTimeAvailability', () => {
  afterEach(() => jest.useRealTimers());

  it("labels hours on the booked day's offset, not today's", () => {
    jest.useFakeTimers().setSystemTime(new Date('2030-01-15T12:00:00Z'));
    const slots = [
      { hour: '08:00', isAvailable: true },
      { hour: '09:00', isAvailable: false },
    ];
    expect(
      getLocalTimeAvailability(slots, 'Europe/Lisbon', '2030-04-20'),
    ).toEqual([
      { hour: '09:00', isAvailable: true },
      { hour: '10:00', isAvailable: false },
    ]);
  });

  it('keeps working hours that cross UTC midnight in order', () => {
    const slots = [
      { hour: '23:00', isAvailable: true },
      { hour: '00:00', isAvailable: true },
    ];
    expect(
      getLocalTimeAvailability(slots, 'Australia/Brisbane', '2030-04-20'),
    ).toEqual([
      { hour: '09:00', isAvailable: true },
      { hour: '10:00', isAvailable: true },
    ]);
  });
});

describe('getDateStringWithoutTimezone', () => {
  it("keeps the picked hour on the browser's clock-change day", () => {
    // The skipped hour of this machine's zone; Lisbon's when it has none (UTC).
    let gap = { day: '2030-03-31', hour: 1 };
    for (let h = 0; h < 365 * 24; h++) {
      const d = new Date(2030, 0, 1, h);
      if (new Date(2030, 0, 1, h + 1).getHours() === (d.getHours() + 2) % 24) {
        const next = new Date(d.getTime() + 3600e3);
        gap = {
          day: dayjs(next).format('YYYY-MM-DD'),
          hour: d.getHours() + 1,
        };
        break;
      }
    }
    const time = `${String(gap.hour).padStart(2, '0')}:00`;
    expect(getDateStringWithoutTimezone(gap.day, time)).toBe(
      `${gap.day} ${time}`,
    );
  });

  it('rolls the end of the last hour to the next day', () => {
    expect(getDateStringWithoutTimezone('2030-04-20', '24:00')).toBe(
      '2030-04-21 00:00',
    );
  });
});
