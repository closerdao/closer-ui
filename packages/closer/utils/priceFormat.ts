import { blockchainConfig } from '../config_blockchain';
import { DEFAULT_CURRENCY } from '../constants';
import {
  formatIntlNumberTwoDecimals,
  formatIsoFiatAmount,
  getDefaultCurrencyLocale,
  isIso4217Currency,
  roundToTwoDecimals,
} from './currencyFormat';

const { BLOCKCHAIN_DAO_TOKEN } = blockchainConfig;

type PriceObject = {
  val?: number | string | null;
  cur?: string | null;
  get?: (key: string) => unknown;
};
export type PriceInput = number | string | PriceObject | null | undefined;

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
