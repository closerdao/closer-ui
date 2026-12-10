import { screen, waitFor } from '@testing-library/react';

import { renderWithNextIntl } from '../../test/utils';
import { getTokenCreditAwardStays } from '../../utils/stays.api';
import TokenCreditAwardStays from './TokenCreditAwardStays';

jest.mock('../../utils/stays.api', () => ({
  getTokenCreditAwardStays: jest.fn(),
}));

const mockedAwards = getTokenCreditAwardStays as jest.Mock;

describe('TokenCreditAwardStays', () => {
  it('lists each stay with its credit awards, linking to the stay', async () => {
    mockedAwards.mockResolvedValue([
      {
        _id: 'stay_1',
        status: 'confirmed',
        start: '2027-01-10T00:00:00.000Z',
        tokenCreditAwards: [
          {
            at: '2026-12-02T10:00:00.000Z',
            amount: 2,
            currency: 'TDF',
            nights: 2,
            reason: '2 TDF staked no longer needed (2 nights dropped)',
          },
          {
            at: '2026-11-20T10:00:00.000Z',
            amount: 1,
            currency: 'TDF',
            nights: 1,
            reason: '1 TDF staked no longer needed (1 night dropped)',
          },
        ],
      },
    ]);
    renderWithNextIntl(<TokenCreditAwardStays />);

    expect(
      await screen.findByText('Credits for unused staked tokens (1)'),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: '10 Jan' })).toHaveAttribute(
      'href',
      '/stay/stay_1',
    );
    expect(
      screen.getByText(/02 Dec: 2\.00 credits, 2 staked nights dropped/),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/20 Nov: 1\.00 credits, 1 staked night dropped/),
    ).toBeInTheDocument();
  });

  it('renders nothing when no stay has an award', async () => {
    mockedAwards.mockResolvedValue([]);
    const { container } = renderWithNextIntl(<TokenCreditAwardStays />);

    await waitFor(() => expect(mockedAwards).toHaveBeenCalled());
    expect(container).toBeEmptyDOMElement();
  });

  it('renders nothing when the read fails', async () => {
    mockedAwards.mockRejectedValue(new Error('No procedure found'));
    const { container } = renderWithNextIntl(<TokenCreditAwardStays />);

    await waitFor(() => expect(mockedAwards).toHaveBeenCalled());
    expect(container).toBeEmptyDOMElement();
  });
});
