import { getListingFiatCurrency } from '../listings.helpers';

describe('getListingFiatCurrency', () => {
  it('prefers the payment fiat currency', () => {
    expect(
      getListingFiatCurrency(
        { fiatCur: 'USD', utilityFiatCur: 'GBP' },
        { utilityFiatCur: 'CHF' },
      ),
    ).toBe('USD');
  });

  it('falls back through utility currencies to EUR', () => {
    expect(getListingFiatCurrency({ utilityFiatCur: 'GBP' })).toBe('GBP');
    expect(getListingFiatCurrency(null, { utilityFiatCur: 'CHF' })).toBe('CHF');
    expect(getListingFiatCurrency()).toBe('EUR');
  });
});
