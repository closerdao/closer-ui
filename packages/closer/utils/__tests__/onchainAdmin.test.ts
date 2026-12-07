import { trpcMock } from '../../test/trpcMock';
import { getDistributionBatches, getRecipients } from '../onchainAdmin';

jest.mock('../trpc', () => require('../../test/trpcMock').mockTrpcModule());

const batches = trpcMock.safe.distributionBatches;
const recipients = trpcMock.onchainAdmin.recipients;

beforeEach(() => jest.clearAllMocks());

describe('getDistributionBatches', () => {
  it('reads safe.distributionBatches by chain and sale ids', async () => {
    batches.query.mockResolvedValue([{ saleId: 's1' }]);
    expect(await getDistributionBatches(42, 's1')).toEqual([{ saleId: 's1' }]);
    expect(batches.query).toHaveBeenCalledWith({ chainId: 42, saleIds: 's1' });
  });
});

describe('getRecipients', () => {
  it('reads onchainAdmin.recipients with the ids it was given', async () => {
    recipients.query.mockResolvedValue([{ _id: 'u1' }]);
    expect(await getRecipients({ ids: 'u1' })).toEqual([{ _id: 'u1' }]);
    expect(recipients.query).toHaveBeenCalledWith({ ids: 'u1' });
  });
});
