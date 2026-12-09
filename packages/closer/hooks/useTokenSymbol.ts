import { useTranslations } from 'next-intl';

import { useConfig } from './useConfig';

export const tokenSymbolFromConfig = (
  config: { token?: { bookingToken?: unknown } } | null | undefined,
): string =>
  String(config?.token?.bookingToken ?? '')
    .trim()
    .replace(/^\$/, '');

/** The village's token as shown next to an amount: "$SUN", or the dictionary's generic word when none is configured. */
export const useTokenSymbol = (): string => {
  const t = useTranslations();
  const symbol = tokenSymbolFromConfig(useConfig());
  return symbol ? `$${symbol}` : t('token_sale_token_symbol');
};
