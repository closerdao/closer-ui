import { trpcMock } from '../../test/trpcMock';
import {
  checkoutStay,
  confirmStayCheckout,
  getStayStripeIntents,
  settleStayStripe,
} from '../stays.api';

jest.mock('../trpc', () => require('../../test/trpcMock').mockTrpcModule());

const stay = trpcMock.stay;

beforeEach(() => jest.clearAllMocks());

describe('stays.checkout', () => {
  it('calls the stay checkout procedures', async () => {
    stay.checkout.mutate!.mockResolvedValue({ settled: false });
    stay.confirmCheckout.mutate!.mockResolvedValue({ _id: 's1' });
    stay.stripeIntents.query!.mockResolvedValue({
      status: 'paid',
      intents: [{ id: 'pi_1' }],
      truncated: false,
    });
    stay.settleStripe.mutate!.mockResolvedValue({ booking: { _id: 's1' } });

    await checkoutStay('s1', ' pm_1 ');
    await checkoutStay('s1');
    await expect(confirmStayCheckout('s1', 'pi_1')).resolves.toEqual({
      _id: 's1',
    });
    await expect(getStayStripeIntents('s1')).resolves.toEqual([{ id: 'pi_1' }]);
    await expect(settleStayStripe('s1', 'stuck')).resolves.toEqual({
      _id: 's1',
    });

    expect(stay.checkout.mutate!.mock.calls).toEqual([
      [{ id: 's1', paymentMethod: 'pm_1' }],
      [{ id: 's1' }],
    ]);
    expect(stay.confirmCheckout.mutate).toHaveBeenCalledWith({
      id: 's1',
      paymentIntentId: 'pi_1',
    });
    expect(stay.stripeIntents.query).toHaveBeenCalledWith({ id: 's1' });
    expect(stay.settleStripe.mutate).toHaveBeenCalledWith({
      id: 's1',
      reason: 'stuck',
    });
  });
});
