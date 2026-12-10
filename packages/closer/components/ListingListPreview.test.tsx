import { screen } from '@testing-library/react';
import { fromJS } from 'immutable';

import { renderWithNextIntl } from '../test/utils';
import ListingListPreview from './ListingListPreview';

jest.mock('../contexts/auth', () => ({
  useAuth: () => ({ user: null }),
}));

const renderListing = (listing: Record<string, unknown>) =>
  renderWithNextIntl(
    <ListingListPreview
      listing={fromJS({ _id: 'l1', name: 'Cabin', ...listing }) as any}
    />,
  );

describe('ListingListPreview', () => {
  it('shows the weekly price in the listing currency', () => {
    renderListing({ fiatPrice: { val: 10, cur: 'USD' } });

    expect(screen.getByText(/\$70\.00/)).toBeInTheDocument();
    expect(screen.getByText('from')).toBeInTheDocument();
    expect(screen.queryByText(/€/)).toBeNull();
  });

  it('shows the hourly price in the listing currency', () => {
    renderListing({
      priceDuration: 'hour',
      fiatHourlyPrice: { val: 15, cur: 'USD' },
    });

    expect(screen.getByText(/\$15\.00/)).toBeInTheDocument();
    expect(screen.queryByText(/€/)).toBeNull();
  });
});
