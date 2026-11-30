import { renderHook, waitFor } from '@testing-library/react';

import type { Stay } from '../../types/stay';
import {
  checkCreditsAvailability,
  getCreditsBalance,
} from '../../utils/stays.api';
import { useStayCreditsEligibility } from '../useStayCreditsEligibility';

jest.mock('../../contexts/auth', () => ({
  useAuth: () => ({ user: { _id: 'user-1' } }),
}));
jest.mock('../../utils/stays.api', () => ({
  ...jest.requireActual('../../utils/stays.api'),
  getCreditsBalance: jest.fn(),
  checkCreditsAvailability: jest.fn(),
}));

const mockBalance = getCreditsBalance as jest.Mock;
const mockAvailability = checkCreditsAvailability as jest.Mock;

const stayWith = (rentalTokenVal: number) =>
  ({
    _id: 'stay-1',
    start: '2026-12-10T00:00:00.000Z',
    end: '2026-12-13T00:00:00.000Z',
    rentalToken: { val: rentalTokenVal, cur: 'TDF' },
    priceLock: { dailyRentalToken: { val: 1, cur: 'TDF' } },
  }) as unknown as Stay;

describe('useStayCreditsEligibility', () => {
  beforeEach(() => {
    mockBalance.mockReset().mockResolvedValue(5);
    mockAvailability.mockReset().mockResolvedValue(true);
  });

  it('checks availability when the stay has tokens to apply', async () => {
    const { result } = renderHook(() => useStayCreditsEligibility(stayWith(3)));

    await waitFor(() =>
      expect(result.current.canApplyCreditsAtStart).toBe(true),
    );
    expect(result.current.creditsBalance).toBe(5);
    expect(mockAvailability).toHaveBeenCalledWith({
      startDate: '2026-12-10T00:00:00.000Z',
      creditsAmount: 3,
      minCreditsAmount: 1,
    });
  });

  it('skips availability when the stay has no tokens, even with a nightly token price', () => {
    renderHook(() => useStayCreditsEligibility(stayWith(0)));

    expect(mockAvailability).not.toHaveBeenCalled();
    expect(mockBalance).not.toHaveBeenCalled();
  });

  it('skips availability for a residency stay with no tokens target', () => {
    const residencyStay = {
      ...stayWith(3),
      residencyAgreementId: 'agreement-1',
    } as unknown as Stay;

    renderHook(() => useStayCreditsEligibility(residencyStay));

    expect(mockAvailability).not.toHaveBeenCalled();
    expect(mockBalance).not.toHaveBeenCalled();
  });
});
