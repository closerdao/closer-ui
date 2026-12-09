import type { ReactNode } from 'react';
import ReactGA from 'react-ga';

import dayjs, { type ConfigType, type Dayjs } from 'dayjs';
import advancedFormat from 'dayjs/plugin/advancedFormat';
import duration from 'dayjs/plugin/duration';
import localizedFormat from 'dayjs/plugin/localizedFormat';
import relativeTime from 'dayjs/plugin/relativeTime';

import { blockchainConfig } from '../config_blockchain';
import { DEFAULT_CURRENCY, REFUND_PERIODS } from '../constants';
import { PaymentType } from '../types';
import type { CancellationPolicy } from '../types/event';
import { ObjectId } from './bsonObjectId';
import {
  formatIntlNumberTwoDecimals,
  formatIsoFiatAmount,
  getDefaultCurrencyLocale,
  isIso4217Currency,
  roundToTwoDecimals,
} from './currencyFormat';
import {
  EMAIL_PATTERN,
  PHONE_PATTERN,
  TAX_NO_PATTERN,
} from './validationPatterns';

dayjs.extend(localizedFormat);
dayjs.extend(relativeTime);
dayjs.extend(duration);
dayjs.extend(advancedFormat);

const { BLOCKCHAIN_DAO_TOKEN } = blockchainConfig;

const ONE_HOUR = 60 * 60 * 1000;

type PriceObject = {
  val?: number | string | null;
  cur?: string | null;
  // Passed by SummaryCosts but never read here.
  app?: string;
  get?: (key: string) => unknown;
};
type PriceInput = number | string | PriceObject | null | undefined;

type SampleField = {
  type: string;
  options?: { value?: unknown }[];
};

type SettingsWithHorizon = {
  maxBookingHorizon?: number;
  maxDuration?: number;
  memberMaxBookingHorizon?: number;
  memberMaxDuration?: number;
};

type DiscountSettings = {
  discountsDaily?: number;
  discountsWeekly?: number;
  discountsMonthly?: number;
};

type ValidationName = keyof typeof validationPatterns;

export const getHashTags = (inputText: string) => {
  const regex = /(?:^|\s)(?:#)([a-zA-Z\d]+)/gm;
  const matches: string[] = [];
  let match;

  while ((match = regex.exec(inputText))) {
    matches.push(match[1]);
  }

  return matches;
};

const urlsRegex =
  /[-a-zA-Z0-9@:%._\+~#=]{1,256}\.[a-zA-Z0-9()]{2,6}\b([-a-zA-Z0-9()@:%_\+.~#?&//=]*)/gi;
export const getUrls = (text: string | null | undefined) =>
  Array.from(new Set((text || '').match(urlsRegex))).map((url) => {
    if (!/^https?:\/\//i.test(url)) {
      return 'http://' + url;
    }
    return url;
  });

export const getTimeDetails = (eventTime: Dayjs) => {
  // '2021-05-1 19:59:59' | '2021-05-1 18:59:59'
  if (!eventTime) {
    throw new Error('Missing eventTime');
  }
  const now = dayjs();
  const oneHourAgo = dayjs(new Date().getTime() - ONE_HOUR);
  if (eventTime.isBefore(now) && eventTime.isAfter(oneHourAgo)) {
    return {
      class: 'now',
      label: 'HAPPENING NOW',
      longLabel: 'Session is in progress!',
    };
  } else if (
    eventTime.isBefore(now.add(7, 'minutes')) &&
    eventTime.isAfter(oneHourAgo)
  ) {
    return {
      class: 'soon',
      label: 'HAPPENING SOON',
      longLabel: 'Starting soon!',
    };
  } else if (eventTime.isBefore(oneHourAgo)) {
    return {
      class: 'past',
      longLabel: `The session took place ${eventTime.from(now)}`,
      label: eventTime.fromNow(), //eventTime.from(now)
    };
  }
  return {
    class: 'future',
    longLabel: `Happening ${eventTime.from(now)}`,
    label: eventTime.fromNow(), //eventTime.from(now)
  };
};

export const priceFormat = (
  price?: PriceInput,
  currency: string | null | undefined = DEFAULT_CURRENCY,
): string => {
  const loc = getDefaultCurrencyLocale();
  const priceObj =
    typeof price === 'object' && price !== null ? price : undefined;
  if (currency === 'credits') {
    const v = roundToTwoDecimals(
      typeof price === 'number' ? price : Number(price),
    );
    return `${formatIntlNumberTwoDecimals(v, loc)} credits`;
  }
  if (priceObj?.cur && priceObj.cur === 'credits') {
    const v = roundToTwoDecimals(Number(priceObj.val));
    return `${formatIntlNumberTwoDecimals(v, loc)} ${priceObj.cur}`;
  }
  if (priceObj?.val === null) {
    const cur = currency || DEFAULT_CURRENCY;
    if (isIso4217Currency(cur)) {
      return formatIsoFiatAmount(0, cur);
    }
    return new Intl.NumberFormat(loc, {
      style: 'currency',
      currency: cur,
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(0);
  }
  if (!currency) {
    currency = DEFAULT_CURRENCY;
  }
  if (typeof price === 'number') {
    const n = roundToTwoDecimals(parseFloat(String(price)));
    if (isIso4217Currency(currency)) {
      return formatIsoFiatAmount(n, currency);
    }
    return new Intl.NumberFormat(loc, {
      style: 'currency',
      currency,
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(n);
  } else if (priceObj?.get && typeof priceObj.get('val') !== 'undefined') {
    const priceValue = roundToTwoDecimals(
      parseFloat(String(priceObj.get('val'))),
    );
    const curFromGet = priceObj.get('cur') as string;
    if (isIso4217Currency(curFromGet)) {
      return formatIsoFiatAmount(priceValue, curFromGet);
    }
    return new Intl.NumberFormat(loc, {
      style: 'currency',
      currency: curFromGet,
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(priceValue);
  } else if (priceObj && typeof priceObj.val !== 'undefined') {
    const priceValue = roundToTwoDecimals(parseFloat(String(priceObj.val)));
    const effectiveCur = priceObj.cur || currency;
    const tokenCurrencies = ['TDF', 'ETH'];
    if (tokenCurrencies.includes(effectiveCur)) {
      return `${formatIntlNumberTwoDecimals(priceValue, loc)} ${effectiveCur}`;
    }
    if (priceObj.cur === BLOCKCHAIN_DAO_TOKEN.symbol) {
      return new Intl.NumberFormat(loc, {
        style: 'currency',
        currency: BLOCKCHAIN_DAO_TOKEN.symbol,
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      })
        .formatToParts(priceValue)
        .map((v, i) => (i === 0 ? '$' + v.value : v.value))
        .join('');
    }
    if (isIso4217Currency(effectiveCur)) {
      return formatIsoFiatAmount(priceValue, effectiveCur);
    }
    return new Intl.NumberFormat(loc, {
      style: 'currency',
      currency: effectiveCur,
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(priceValue);
  } else {
    const effectiveCur = priceObj?.cur || currency;
    const tokenCurrencies = ['TDF', 'ETH'];
    if (effectiveCur && tokenCurrencies.includes(effectiveCur)) {
      return `${formatIntlNumberTwoDecimals(0, loc)} ${effectiveCur}`;
    }
    if (priceObj?.cur && isIso4217Currency(priceObj.cur)) {
      return formatIsoFiatAmount(0, priceObj.cur);
    }
    const fallbackCur = currency || 'EUR';
    if (isIso4217Currency(fallbackCur)) {
      return formatIsoFiatAmount(0, fallbackCur);
    }
    return priceObj?.cur
      ? `${formatIntlNumberTwoDecimals(0, loc)} ${priceObj.cur}`
      : new Intl.NumberFormat(loc, {
          style: 'currency',
          currency: fallbackCur,
          minimumFractionDigits: 2,
          maximumFractionDigits: 2,
        }).format(0);
  }
};

export const prependHttp = (url: string, { https = true } = {}) => {
  if (typeof url !== 'string') {
    throw new TypeError(
      `Expected \`url\` to be of type \`string\`, got \`${typeof url}\``,
    );
  }

  url = url.trim();

  if (/^\.*\/|^(?!localhost)\w+?:/.test(url)) {
    return url;
  }

  return url.replace(/^(?!(?:\w+?:)?\/\/)/, https ? 'https://' : 'http://');
};

export const getSample = (field: SampleField) => {
  switch (field.type) {
    case 'text':
    case 'longtext':
    case 'textarea':
    case 'email':
    case 'phone':
      return '';
    case 'number':
      return 0;
    case 'currency':
      return {
        cur: 'EUR',
        val: 0,
      };
    case 'tags':
      return [];
    case 'photos':
      return [];
    case 'date':
      return new Date();
    case 'switch':
      return false;
    case 'datetime':
    case 'photo':
      return null;
    case 'ticketOptions':
      return [
        {
          id: new ObjectId().toString(),
          name: '',
          icon: null,
          price: 0,
          currency: 'EUR',
          disclaimer: '',
          limit: 0,
        },
      ];
    case 'fields':
      return [];
    // Every bucket is optional — an event that sets nothing falls back to the
    // booking settings, so a fresh event must not post an empty policy object.
    case 'cancellationPolicy':
      return undefined;
    case 'discounts':
      return [
        {
          id: new ObjectId().toString(),
          name: '',
          code: '',
          percent: '',
          val: '',
        },
      ];
    case 'select':
      return field.options && field.options[0] && field.options[0].value;
    case 'multi-select':
      return [];
    case 'currencies':
      return [
        {
          cur: 'EUR',
          val: 0,
        },
      ];
    case 'learnEditor':
      return [];
    case 'note':
      return undefined;
    default:
      throw new Error(`Invalid model type:${field.type}`);
  }
};

export const calculateRefundTotal = ({
  bookingStatus,
  fiatPrice,
  tokenOrCreditPrice,
  policy,
  startDate,
  paymentType,
}: {
  bookingStatus?: string;
  fiatPrice: { val: number; cur: string };
  tokenOrCreditPrice: { val: number };
  policy?: CancellationPolicy | null;
  startDate?: ConfigType;
  paymentType?: PaymentType;
}) => {
  // A missing policy bucket multiplies by undefined, i.e. NaN.
  const {
    default: defaultRefund = NaN,
    lastmonth = NaN,
    lastweek = NaN,
    lastday = NaN,
  } = policy || {};
  const bookingStartDate = dayjs(startDate);

  const isTokenOrCreditPayment =
    paymentType === PaymentType.PARTIAL_TOKENS ||
    paymentType === PaymentType.FULL_TOKENS ||
    paymentType === PaymentType.PARTIAL_CREDITS ||
    paymentType === PaymentType.FULL_CREDITS;

  // Non-token payments yield NaN, as the old (0).val read did.
  const localTokenOrCreditVal = isTokenOrCreditPayment
    ? tokenOrCreditPrice.val
    : NaN;

  const now = dayjs();
  const daysUntilBookingStart = bookingStartDate.diff(now, 'days');
  if (
    bookingStatus === 'pending' ||
    bookingStatus === 'confirmed' ||
    bookingStatus === 'open'
  ) {
    return {
      fiat: { val: 0, cur: fiatPrice.cur },
      tokensOrCredits: {
        val: 0,
        cur: 'credits',
      },
    };
  }

  if (daysUntilBookingStart > REFUND_PERIODS.MONTH) {
    return {
      fiat: { val: fiatPrice.val * defaultRefund, cur: fiatPrice.cur },
      tokensOrCredits: {
        val: localTokenOrCreditVal * defaultRefund,
        cur: 'credits',
      },
    };
  }
  if (daysUntilBookingStart >= REFUND_PERIODS.WEEK) {
    return {
      fiat: { val: fiatPrice.val * lastmonth, cur: fiatPrice.cur },
      tokensOrCredits: {
        val: localTokenOrCreditVal * lastmonth,
        cur: 'credits',
      },
    };
  }
  if (daysUntilBookingStart > REFUND_PERIODS.DAY) {
    return {
      fiat: { val: fiatPrice.val * lastweek, cur: fiatPrice.cur },
      tokensOrCredits: {
        val: localTokenOrCreditVal * lastweek,
        cur: 'credits',
      },
    };
  }
  if (daysUntilBookingStart > REFUND_PERIODS.LASTDAY) {
    return {
      fiat: { val: fiatPrice.val * lastday, cur: fiatPrice.cur },
      tokensOrCredits: {
        val: localTokenOrCreditVal * lastday,
        cur: 'credits',
      },
    };
  }

  return {
    fiat: { val: fiatPrice.val * defaultRefund, cur: fiatPrice.cur },
    tokensOrCredits: {
      val: localTokenOrCreditVal * defaultRefund,
      cur: 'credits',
    },
  };
};

export const checkIfBookingEqBlockchain = (
  booking: unknown[][],
  blockchain: unknown[][] | null | undefined,
) => {
  if (!blockchain) {
    return false;
  }
  const isBookingMatchBlockchain = booking.every(([year, day]) =>
    blockchain.some(
      ([_, bookedYear, bookedDay]) => bookedYear === year && bookedDay === day,
    ),
  );
  return isBookingMatchBlockchain;
};

export const formatCurrency = (currency: string) => {
  const symbol: Record<string, string> = {
    USD: '$',
    EUR: '€',
    TDF: '$',
  };
  return `${symbol[currency]} ${currency}`;
};

export const getVatInfo = (
  total: { val: number; cur?: string } | null | undefined,
  vatRate?: number | string | null,
) => {
  if (vatRate) {
    const vatAmount =
      (Number(total?.val) * Number(vatRate)) / (1 + Number(vatRate));
    return `${priceFormat(vatAmount, total?.cur)}
    (${Number(vatRate) * 100}%)`;
  }
  return '';
};

export const getCurrencySymbol = (currency: string) => {
  const symbol: Record<string, string> = {
    USD: '$',
    EUR: '€',
    TDF: '$TDF',
  };
  return `${symbol[currency]}`;
};

export const getNextMonthName = () => {
  const currentDate = dayjs();
  const nextMonth = currentDate.add(1, 'month');
  return nextMonth.format('MMMM');
};
const validationPatterns = {
  email: EMAIL_PATTERN,
  phone: PHONE_PATTERN,
  taxNo: TAX_NO_PATTERN,
  swissAddress: /Switzerland/i,
  usAddress: /\s\b(us|usa|united\sstates)\b/,
};

const doesRegexMatch = (value: string, validation: string) => {
  const pattern = validationPatterns[validation as ValidationName];
  if (pattern) {
    return pattern.test(value);
  }
  return true;
};

export const isInputValid = (value: string, validation: string) => {
  return doesRegexMatch(value, validation);
};

export const validatePassword = (password: unknown) => {
  if (!password || typeof password !== 'string') {
    return { isValid: false, error: 'Password must be a string' };
  }

  if (password.length < 5) {
    return {
      isValid: false,
      error: 'Password must be at least 5 characters long',
    };
  }

  if (!/\d/.test(password)) {
    return {
      isValid: false,
      error: 'Password must contain at least one number (0-9)',
    };
  }

  if (!/[a-zA-Z]/.test(password)) {
    return {
      isValid: false,
      error: 'Password must contain at least one letter (a-z or A-Z)',
    };
  }

  return { isValid: true, error: null };
};

export const doesAddressMatchPattern = (value: string, validation: string) => {
  return doesRegexMatch(value, validation);
};

export const getCreatedPeriodFilter = (period: string) => {
  {
    const today = new Date();
    let startDate;

    switch (period) {
      case 'last-week':
        startDate = new Date(today);
        startDate.setDate(today.getDate() - 7);
        break;
      case 'last-month':
        startDate = new Date(today);
        startDate.setMonth(today.getMonth() - 1);
        break;
      case 'last-3-months':
        startDate = new Date(today);
        startDate.setMonth(today.getMonth() - 3);
        break;
      case 'last-6-months':
        startDate = new Date(today);
        startDate.setMonth(today.getMonth() - 6);
        break;
      default:
        return null;
    }

    return {
      $gte: startDate,
    };
  }
};

export const prepareUserDataForCsvExport = (
  usersData: {
    toJS: () => {
      screenname?: string;
      email?: string;
      walletAddress?: string;
      created?: string;
      roles?: string[];
    };
  }[],
) => {
  const headers = [
    { label: 'Name', key: 'name' },
    { label: 'Email', key: 'email' },
    { label: 'Wallet address', key: 'walletAddress' },
    { label: 'Roles', key: 'roles' },
    { label: 'Created', key: 'created' },
  ];

  const data = usersData.map((userMap) => {
    const user = userMap.toJS();
    return {
      name: user.screenname,
      email: user.email,
      walletAddress: user.walletAddress || '-',
      created: user.created,
      roles: (user.roles && user.roles.join()) || '-',
    };
  });

  return { headers, data };
};

export const sendAnalyticsEvent = (
  action: string,
  category: string,
  label?: string,
) => {
  ReactGA.event({
    action,
    category,
    label,
  });
};

export const getMaxBookingHorizon = (
  settings: SettingsWithHorizon | null | undefined,
  isMember?: boolean,
) => {
  if (settings) {
    if (isMember) {
      return [settings.memberMaxBookingHorizon, settings.memberMaxDuration];
    }
    return [settings.maxBookingHorizon, settings.maxDuration];
  }
  return [0, 0];
};

export const calculateFullDaysDifference = (
  targetDate: string | number | Date,
) => {
  const currentDate = new Date();
  const timeDifference = currentDate.getTime() - new Date(targetDate).getTime();
  const millisecondsInADay = 24 * 60 * 60 * 1000;
  const fullDaysDifference = Math.floor(timeDifference / millisecondsInADay);
  return fullDaysDifference;
};

export const getBookingRate = (durationInDays: number) =>
  durationInDays >= 28 ? 'monthly' : durationInDays >= 7 ? 'weekly' : 'daily';

export const getDiscountRate = (
  durationName: string,
  settings: DiscountSettings,
) => {
  switch (durationName) {
    case 'monthly':
      return settings.discountsMonthly;
    case 'weekly':
      return settings.discountsWeekly;
    case 'daily':
      return settings.discountsDaily;
    default:
      return settings.discountsDaily;
  }
};

export const doAllKeysHaveValues = (
  obj: Record<string, unknown> | null | undefined,
  keys: string[],
) => {
  if (!obj) return false;
  for (const key of keys) {
    if (!(key in obj) || !obj[key]) {
      return false;
    }
  }
  return true;
};

export const calculateSubscriptionPrice = (
  plan: { price: number | string; tiersAvailable?: boolean } | null | undefined,
  monthlyCredits: number,
) => {
  if (!plan) {
    return 0;
  }

  if (!plan.tiersAvailable) {
    return Number(plan.price);
  }

  if (plan.tiersAvailable) {
    return Number(plan.price) * monthlyCredits;
  }

  throw new Error(
    `Could not calculate subscription price for this amount of credits ${monthlyCredits}.`,
  );
};

export function withBoldStyle(
  phrase: string,
  boldPart: string,
): string | ReactNode[] {
  const startIndex = phrase.indexOf(boldPart);
  const endIndex = startIndex + boldPart.length;
  const preBold = phrase.slice(0, startIndex);
  const bold = phrase.slice(startIndex, endIndex);
  const postBold = phrase.slice(endIndex);
  if (startIndex === -1) {
    return phrase;
  }
  return [preBold, <b key="mid">{bold}</b>, postBold].filter(
    (part) => part !== '',
  );
}
