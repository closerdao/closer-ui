import { useRouter } from 'next/router';

import { screen } from '@testing-library/react';

import { WalletProvider } from '../../../contexts/wallet';
import { renderWithNextIntl } from '../../../test/utils';
import { fetchListing } from '../../../utils/listings';
import { getStay, updateStayOptions } from '../../../utils/stays.api';
import StayCheckoutPage from './stayCheckoutPage';

jest.mock('../../../utils/stays.api', () => ({
  ...jest.requireActual('../../../utils/stays.api'),
  getStay: jest.fn(),
  updateStayOptions: jest.fn(),
}));

jest.mock('../../../utils/listings', () => ({
  fetchListing: jest.fn(),
}));

jest.mock('../../../utils/metrics', () => ({
  ...jest.requireActual('../../../utils/metrics'),
  logMetric: jest.fn(),
}));

jest.mock('../../../contexts/auth', () => ({
  useAuth: () => ({
    isAuthenticated: true,
    user: { _id: 'user-1', email: 'guest@example.com', roles: ['member'] },
    isLoading: false,
  }),
}));

const draftStay = {
  _id: 'stay-1',
  status: 'draft',
  listing: 'listing-1',
  start: '2026-11-01T10:00:00.000Z',
  end: '2026-11-01T12:00:00.000Z',
  duration: 2,
  adults: 1,
  children: 0,
  infants: 0,
  createdBy: 'user-1',
  managedBy: ['user-1'],
};

const renderCheckout = (priceDuration: 'hour' | 'night') => {
  (fetchListing as jest.Mock).mockResolvedValue({
    _id: 'listing-1',
    name: 'Sauna',
    priceDuration,
    photos: [],
  });
  return renderWithNextIntl(
    <WalletProvider>
      <StayCheckoutPage
        bookingSettings={{ enabled: true, foodOptionEnabled: true } as any}
        generalConfig={null}
        volunteerConfig={null}
        foodOptions={
          [
            {
              _id: 'food-1',
              name: 'Chef meals',
              price: 20,
              photos: [],
              isDefault: true,
              availableFor: ['guests'],
            },
          ] as any
        }
      />
    </WalletProvider>,
  );
};

const creditsButton = () =>
  screen.queryByRole('button', { name: /apply credits/i });

describe('/stay/create/[id] hourly stay', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.mocked(useRouter).mockReturnValue({
      query: { slug: 'stay-1' },
      isReady: true,
    } as any);
    (getStay as jest.Mock).mockResolvedValue(draftStay);
  });

  it('offers credits and food on a nightly stay', async () => {
    renderCheckout('night');

    expect(await screen.findByText('2 nights')).toBeInTheDocument();
    expect(creditsButton()).toBeInTheDocument();
    expect(
      screen.getByRole('checkbox', { name: /chef meals/i }),
    ).toBeInTheDocument();
  });

  it('shows the hours and offers neither credits nor food', async () => {
    renderCheckout('hour');

    expect(await screen.findByText('2 hours')).toBeInTheDocument();
    expect(creditsButton()).not.toBeInTheDocument();
    expect(
      screen.queryByRole('checkbox', { name: /chef meals/i }),
    ).not.toBeInTheDocument();
  });

  it('adds no food to the draft while its listing is unknown', async () => {
    renderCheckout('hour');
    (fetchListing as jest.Mock).mockRejectedValue(new Error('down'));

    expect(await screen.findByText('2 nights')).toBeInTheDocument();
    expect(updateStayOptions).not.toHaveBeenCalledWith(
      'stay-1',
      expect.objectContaining({ foodOption: 'food_package' }),
    );
  });
});
