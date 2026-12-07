import type { PendingModification, Stay } from '../../types/stay';
import { buildStayTokenStakePlan } from '../stays.api';

describe('buildStayTokenStakePlan with a held change', () => {
  const nights = [
    [2027, 60],
    [2027, 61],
  ];
  const confirmedStay = {
    _id: 'stay_1',
    priceLock: {
      tokenStakePlan: {
        dates: nights,
        pricePerNightWei: '1000000000000000000',
        decimals: 18,
        displayDecimals: 6,
      },
    },
  } as unknown as Stay;

  it('signs the proposed nights while a quote is held', () => {
    const proposedNights = [...nights, [2027, 62]];
    const stay = {
      ...confirmedStay,
      pendingModification: {
        quote: {
          priceLockPreview: {
            tokenStakePlan: {
              dates: proposedNights,
              pricePerNightWei: '1000000000000000000',
              decimals: 18,
              displayDecimals: 6,
            },
          },
        },
      } as unknown as PendingModification,
    } as Stay;

    expect(buildStayTokenStakePlan(stay)?.bookingNights).toHaveLength(3);
  });

  it('falls back to the confirmed price lock when nothing is held', () => {
    expect(buildStayTokenStakePlan(confirmedStay)?.bookingNights).toHaveLength(
      2,
    );
  });
});
