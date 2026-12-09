import type { StayMoney } from '../types/stay';

export type StayVatLine = {
  line: 'accommodation' | 'utility' | 'food' | 'event' | 'adjustment';
  /** VAT rate as a fraction (0.23 = 23%). */
  rate: number;
  /** VAT included in the line's gross amount. */
  amount: StayMoney;
};

/**
 * Stored rates mix conventions — `payment.vatRate` is a fraction (0.23) while
 * `vatByProductType` holds percentages (17, 21) — so anything above 1 is read
 * as a percentage. Same rule as AccountingEntitiesVatFields' hint formatter.
 */
export function normalizeVatRate(
  rate: number | undefined | null,
): number | null {
  if (rate == null) return null;
  const n = Number(rate);
  if (Number.isNaN(n) || n < 0) return null;
  return n > 1 ? n / 100 : n;
}

/** ≥2 lines taxed at ≥2 distinct rates — the only case worth itemizing. */
export function hasMultipleVatRates(rows: StayVatLine[]): boolean {
  return rows.length >= 2 && new Set(rows.map((r) => r.rate)).size >= 2;
}

/** 0.17 → "17", 0.065 → "6.5" */
export function formatVatRatePercent(rate: number): string {
  return String(Math.round(rate * 10000) / 100);
}
