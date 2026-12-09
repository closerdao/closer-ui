import { screen } from '@testing-library/react';

import { renderWithNextIntl } from '../test/utils';
import type { PriceLock } from '../types/stay';
import type { StayVatLine } from '../utils/stayVat';
import StayVatSummary from './StayVatSummary';

const money = (val: number) => ({ val, cur: 'EUR' });

const priceLock = (vat: number, vatBreakdown?: StayVatLine[]): PriceLock =>
  ({
    lines: {
      accommodation: money(117),
      accommodationGross: money(117),
      utility: money(0),
      food: money(121),
      event: money(0),
    },
    subtotal: money(238),
    vat: money(vat),
    vatBreakdown,
    total: money(238),
    currency: 'EUR',
  }) as PriceLock;

const line = (
  name: StayVatLine['line'],
  rate: number,
  val: number,
): StayVatLine => ({ line: name, rate, amount: money(val) });

describe('StayVatSummary', () => {
  it('shows the price lock total without a breakdown', () => {
    renderWithNextIntl(<StayVatSummary priceLock={priceLock(17)} />);

    expect(screen.getByText('Including Tax (VAT)')).toBeInTheDocument();
    expect(screen.getByText(/17/)).toBeInTheDocument();
    expect(screen.queryByText(/Accommodation \(/)).not.toBeInTheDocument();
  });

  it('itemizes the stored lines when they carry different rates', () => {
    renderWithNextIntl(
      <StayVatSummary
        priceLock={priceLock(38, [
          line('accommodation', 0.17, 17),
          line('food', 0.21, 21),
        ])}
      />,
    );

    expect(screen.getByText('Accommodation (17%)')).toBeInTheDocument();
    expect(screen.getByText('Food (21%)')).toBeInTheDocument();
    // Matched loosely since priceFormat's separators depend on the machine locale.
    expect(screen.getByText(/38/)).toBeInTheDocument();
  });

  it('keeps a single row when every stored line shares one rate', () => {
    renderWithNextIntl(
      <StayVatSummary
        priceLock={priceLock(45, [
          line('accommodation', 0.23, 22),
          line('food', 0.23, 23),
        ])}
      />,
    );

    expect(screen.queryByText(/Accommodation \(/)).not.toBeInTheDocument();
    expect(screen.queryByText(/Food \(/)).not.toBeInTheDocument();
  });
});
