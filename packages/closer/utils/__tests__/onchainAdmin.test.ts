import { getDistributionBatches, getRecipients } from '../onchainAdmin';
import { trpc } from '../trpc';

jest.mock('../trpc', () => ({
  ...jest.requireActual('../trpc'),
  trpc: {
    safe: { distributionBatches: { query: jest.fn() } },
    onchainAdmin: { recipients: { query: jest.fn() } },
  },
}));

const batches = trpc.safe.distributionBatches as unknown as {
  query: jest.Mock;
};
const recipients = trpc.onchainAdmin.recipients as unknown as {
  query: jest.Mock;
};

beforeEach(() => jest.clearAllMocks());

describe('getDistributionBatches', () => {
  it('uses the procedure when tRPC is on', async () => {
    batches.query.mockResolvedValue([{ saleId: 's1' }]);
    expect(await getDistributionBatches(42, 's1')).toEqual([{ saleId: 's1' }]);
    expect(batches.query).toHaveBeenCalledWith({ chainId: 42, saleIds: 's1' });
  });
});

describe('getRecipients', () => {
  it('uses the procedure when tRPC is on', async () => {
    recipients.query.mockResolvedValue([{ _id: 'u1' }]);
    expect(await getRecipients({ ids: 'u1' })).toEqual([{ _id: 'u1' }]);
    expect(recipients.query).toHaveBeenCalledWith({ ids: 'u1' });
  });
});
