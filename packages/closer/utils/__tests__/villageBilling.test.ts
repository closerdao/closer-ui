import { trpc } from '../trpc';
import {
  VillageBillingError,
  fetchVillageBilling,
  rotateVillageBilling,
  setVillageBillingStatus,
} from '../villageBilling.utils';

jest.mock('../trpc', () => {
  const proc = () => ({ query: jest.fn(), mutate: jest.fn() });
  return {
    ...jest.requireActual('../trpc'),
    trpc: {
      villageBilling: Object.fromEntries(
        ['get', 'rotateKey', 'setStatus'].map((name) => [name, proc()]),
      ),
    },
  };
});

const procs = trpc.villageBilling as unknown as Record<
  string,
  { query: jest.Mock; mutate: jest.Mock }
>;
const summary = { villageId: 'v1', status: 'active' };
const credentials = {
  villageId: 'v1',
  hubUrl: 'https://hub',
  secret: 's3cret',
};

beforeEach(() => {
  jest.clearAllMocks();
});

describe('village billing procedures', () => {
  it('uses the procedures', async () => {
    procs.get.query.mockResolvedValue(summary);
    procs.rotateKey.mutate.mockResolvedValue(credentials);
    procs.setStatus.mutate.mockResolvedValue(summary);
    expect(await fetchVillageBilling('v1')).toEqual(summary);
    expect(await rotateVillageBilling('v1')).toEqual(credentials);
    expect(procs.rotateKey.mutate).toHaveBeenCalledWith({ villageId: 'v1' });
    expect(await setVillageBillingStatus('v1', 'revoked')).toEqual(summary);
    expect(procs.get.query).toHaveBeenCalledWith({ villageId: 'v1' });
    expect(procs.setStatus.mutate).toHaveBeenCalledWith({
      villageId: 'v1',
      status: 'revoked',
    });
  });

  it('wraps a failure as VillageBillingError with the API text', async () => {
    const { TRPCClientError } = jest.requireActual('@trpc/client');
    const err = new TRPCClientError('Only admins can manage village billing.', {
      result: { error: { message: 'x', code: -1, data: {} } },
    } as any);
    (err as any).data = { httpStatus: 403 };
    procs.get.query.mockRejectedValue(err);
    const caught = await fetchVillageBilling('v1').catch((e) => e);
    expect(caught).toBeInstanceOf(VillageBillingError);
    expect(caught).toMatchObject({
      message: 'Only admins can manage village billing.',
      status: 403,
    });
  });
});
