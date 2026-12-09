import {
  formatVatRatePercent,
  hasMultipleVatRates,
  normalizeVatRate,
} from '../stayVat';

describe('normalizeVatRate', () => {
  it('reads values above 1 as percentages and fractions as-is', () => {
    expect(normalizeVatRate(17)).toBeCloseTo(0.17);
    expect(normalizeVatRate(0.23)).toBeCloseTo(0.23);
    expect(normalizeVatRate(0)).toBe(0);
  });

  it('rejects missing or invalid rates', () => {
    expect(normalizeVatRate(undefined)).toBeNull();
    expect(normalizeVatRate(null)).toBeNull();
    expect(normalizeVatRate(-1)).toBeNull();
    expect(normalizeVatRate(NaN)).toBeNull();
  });
});

describe('hasMultipleVatRates', () => {
  const row = (line: 'accommodation' | 'food', rate: number) => ({
    line,
    rate,
    amount: { val: 1, cur: 'EUR' },
  });

  it('is true only for 2+ lines at 2+ distinct rates', () => {
    expect(
      hasMultipleVatRates([row('accommodation', 0.17), row('food', 0.21)]),
    ).toBe(true);
    expect(
      hasMultipleVatRates([row('accommodation', 0.23), row('food', 0.23)]),
    ).toBe(false);
    expect(hasMultipleVatRates([row('accommodation', 0.17)])).toBe(false);
  });
});

describe('formatVatRatePercent', () => {
  it('formats fractions as percentages without trailing noise', () => {
    expect(formatVatRatePercent(0.17)).toBe('17');
    expect(formatVatRatePercent(0.065)).toBe('6.5');
    expect(formatVatRatePercent(0)).toBe('0');
  });
});
