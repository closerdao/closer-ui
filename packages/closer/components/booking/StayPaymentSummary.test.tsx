import { screen } from '@testing-library/react';

import { renderWithNextIntl } from '../../test/utils';
import type { PriceLock, Stay } from '../../types/stay';
import { computeFiatOwed, formatStayMoney } from '../../utils/stays.api';
import { StayPaymentSummary } from './StayPaymentSummary';

const eur = (val: number) => ({ val, cur: 'EUR' });
const tdf = (val: number) => ({ val, cur: 'TDF' });
const credits = (val: number) => ({ val, cur: 'credits' });

const lock = (over: Partial<PriceLock> = {}): PriceLock =>
  ({
    lines: {
      accommodation: eur(300),
      accommodationGross: eur(300),
      utility: eur(30),
      food: eur(0),
      event: eur(0),
    },
    subtotal: eur(330),
    vat: eur(19.5),
    total: eur(330),
    appliedTokens: tdf(0),
    appliedCredits: credits(0),
    currency: 'EUR',
    ...over,
  }) as PriceLock;

const stay = (over: Partial<Stay> = {}): Stay =>
  ({
    _id: 'stay_1',
    status: 'confirmed',
    createdBy: 'guest_1',
    priceLock: lock(),
    fiatTarget: eur(330),
    ...over,
  }) as Stay;

const renderSummary = (value: Stay) =>
  renderWithNextIntl(
    <StayPaymentSummary
      stay={value}
      fiatOwed={computeFiatOwed(value)}
      fiatCur="EUR"
    />,
  );

const amountOf = (label: string | RegExp) =>
  screen.getByText(label).nextElementSibling?.textContent;
const amountDue = () =>
  screen.getByTestId('stay-payment-amount-due').textContent;

describe('StayPaymentSummary', () => {
  it('shows a fiat-only stay with its VAT and the whole total due', () => {
    renderSummary(stay());

    expect(amountOf('Accommodation')).toBe(formatStayMoney(eur(300)));
    expect(amountOf('Utilities')).toBe(formatStayMoney(eur(30)));
    expect(amountOf('Total')).toBe(formatStayMoney(eur(330)));
    expect(amountOf('Including Tax (VAT)')).toBe(formatStayMoney(eur(19.5)));
    expect(amountDue()).toBe(formatStayMoney(eur(330)));
    expect(screen.queryByText('Accommodation in tokens')).toBeNull();
  });

  it('shows tokens covering the accommodation and only the rest due in fiat', () => {
    renderSummary(
      stay({
        priceLock: lock({
          lines: { ...lock().lines, accommodation: eur(0) },
          total: eur(30),
          appliedTokens: tdf(3),
        }),
        fiatTarget: eur(30),
        tokensTarget: tdf(3),
      }),
    );

    expect(screen.queryByText('Accommodation')).toBeNull();
    expect(amountOf('Accommodation in tokens')).toBe(formatStayMoney(tdf(3)));
    expect(amountOf('Total')).toBe(
      `${formatStayMoney(eur(30))} · ${formatStayMoney(tdf(3))}`,
    );
    expect(amountDue()).toBe(formatStayMoney(eur(30)));
  });

  it('shows credits covering part of the accommodation and what was redeemed', () => {
    renderSummary(
      stay({
        priceLock: lock({
          lines: { ...lock().lines, accommodation: eur(200) },
          total: eur(230),
          appliedCredits: credits(1),
        }),
        fiatTarget: eur(230),
        creditsTarget: credits(1),
        creditsPaid: credits(1),
      }),
    );

    expect(amountOf('Accommodation')).toBe(formatStayMoney(eur(200)));
    expect(amountOf('Accommodation in credits')).toBe(
      formatStayMoney(credits(1)),
    );
    expect(amountOf('Credits redeemed')).toBe(formatStayMoney(credits(1)));
    expect(amountDue()).toBe(formatStayMoney(eur(230)));
  });

  it('names the accommodation discount the price lock applied', () => {
    renderSummary(
      stay({
        priceLock: lock({
          accommodationDiscount: {
            duration: { tier: 'weekly', fraction: 0.1 },
            passport: { fraction: 0 },
            combinedFraction: 0.1,
          } as PriceLock['accommodationDiscount'],
        }),
      }),
    );

    expect(screen.getByText('Duration −10%')).toBeInTheDocument();
    expect(amountOf('Accommodation')).toBe(formatStayMoney(eur(300)));
  });

  it('takes card payments off what is due on a partly paid stay', () => {
    renderSummary(
      stay({
        fiatPaid: eur(100),
        tokensStaked: tdf(2),
        paymentDelta: { fiat: eur(100) },
      }),
    );

    expect(amountOf('Card payments applied')).toBe(
      `−${formatStayMoney(eur(100))}`,
    );
    expect(amountOf('Tokens staked')).toBe(formatStayMoney(tdf(2)));
    expect(amountDue()).toBe(formatStayMoney(eur(230)));
    expect(
      screen.getByText(/includes a balance from a recent change/),
    ).toBeInTheDocument();
  });

  it('shows only the totals of a stay without a price lock', () => {
    renderSummary(stay({ priceLock: undefined, fiatTarget: eur(90) }));

    expect(amountOf('Total')).toBe(formatStayMoney(eur(90)));
    expect(screen.queryByText('Including Tax (VAT)')).toBeNull();
    expect(amountDue()).toBe(formatStayMoney(eur(90)));
  });

  it('explains what a held change adds to a paid stay', () => {
    renderSummary(
      stay({
        fiatPaid: eur(330),
        pendingModification: {
          id: 'mod_1',
          type: 'dates',
          status: 'pending-payment',
          requestedBy: 'guest_1',
          requestedAt: '2026-12-01T00:00:00.000Z',
          expiresAt: null,
          overrides: {},
          quote: {
            fiatDelta: 80,
            currency: 'EUR',
            priceLockPreview: lock({ total: eur(410) }),
          },
        },
      }),
    );

    expect(amountOf('Total')).toBe(formatStayMoney(eur(330)));
    expect(amountOf('Card payments applied')).toBe(
      `−${formatStayMoney(eur(330))}`,
    );
    expect(amountOf('Change to your stay')).toBe(formatStayMoney(eur(80)));
    expect(amountDue()).toBe(formatStayMoney(eur(80)));
  });

  it('shows the size of a held change on a partly paid stay, not what is owed', () => {
    renderSummary(
      stay({
        fiatPaid: eur(100),
        pendingModification: {
          id: 'mod_1',
          type: 'dates',
          status: 'pending-payment',
          requestedBy: 'guest_1',
          requestedAt: '2026-12-01T00:00:00.000Z',
          expiresAt: null,
          overrides: {},
          quote: {
            fiatDelta: 310,
            currency: 'EUR',
            priceLockPreview: lock({ total: eur(410) }),
          },
        },
      }),
    );

    expect(amountOf('Change to your stay')).toBe(formatStayMoney(eur(80)));
    expect(amountDue()).toBe(formatStayMoney(eur(310)));
  });

  it('shows a host adjustment in the breakdown', () => {
    renderSummary(
      stay({
        priceLock: lock({
          lines: {
            ...lock().lines,
            adjustment: { val: -30, cur: 'EUR', requested: -30 },
          },
          total: eur(300),
        }),
        fiatTarget: eur(300),
      }),
    );

    expect(amountOf('Adjustment by host')).toBe(formatStayMoney(eur(-30)));
    expect(amountOf('Total')).toBe(formatStayMoney(eur(300)));
    expect(amountDue()).toBe(formatStayMoney(eur(300)));
    expect(screen.queryByText('Change to your stay')).toBeNull();
  });

  it('shows nothing due on an overpaid stay', () => {
    renderSummary(stay({ fiatPaid: eur(400) }));

    expect(amountOf('Card payments applied')).toBe(
      `−${formatStayMoney(eur(400))}`,
    );
    expect(amountDue()).toBe(formatStayMoney(eur(0)));
  });

  it('leaves out the total when the stay has no price yet', () => {
    renderSummary(stay({ priceLock: undefined, fiatTarget: undefined }));

    expect(screen.queryByText('Total')).toBeNull();
  });
});
