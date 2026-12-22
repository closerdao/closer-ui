import React from 'react';

import FundraisingWidget from '../components/FundraisingWidget';

import { act, screen } from '@testing-library/react';

import { trpcMock } from './trpcMock';
import { renderWithAuth } from './utils';

jest.mock('../utils/trpc', () => require('./trpcMock').mockTrpcModule());

const { charge, sale } = trpcMock;
const milestones = [
  { id: 'm1', name: 'Roof', goal: 500000, start: '2026-03-01' },
];

const renderNavWidget = async () => {
  renderWithAuth(<FundraisingWidget variant="nav" milestones={milestones} />);
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
};

describe('FundraisingWidget, signed out', () => {
  beforeEach(() => {
    localStorage.clear();
    for (const read of [charge.sum, charge.count, sale.sum, sale.count]) {
      read.query.mockReset();
      read.query.mockResolvedValue(0);
    }
    charge.fundraisingBreakdown.query.mockReset();
  });

  it('shows the total from one read', async () => {
    charge.fundraisingBreakdown.query.mockResolvedValue({
      totalRaised: 123456,
      cryptoTotal: 0,
      fiatTotal: 0,
    });
    await renderNavWidget();

    expect(screen.getByText(/123.?456/)).toBeInTheDocument();
    expect(charge.fundraisingBreakdown.query).toHaveBeenCalledTimes(1);
    for (const read of [charge.sum, charge.count, sale.sum, sale.count]) {
      expect(read.query).not.toHaveBeenCalled();
    }
  });

  it('shows no amount when the read fails', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => undefined);
    charge.fundraisingBreakdown.query.mockRejectedValue(new Error('down'));
    await renderNavWidget();

    expect(screen.getByText('...')).toBeInTheDocument();
    expect(screen.queryByText(/€/)).not.toBeInTheDocument();
  });
});
