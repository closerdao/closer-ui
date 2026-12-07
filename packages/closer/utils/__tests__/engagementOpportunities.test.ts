import { trpcMock } from '../../test/trpcMock';
import {
  appendEngagementHistory,
  approveEngagementOpportunity,
  dismissEngagementOpportunity,
  fetchEngagementOpportunities,
  fetchSampleEmail,
  patchEngagementOpportunity,
} from '../engagementOpportunities';

jest.mock('../trpc', () => require('../../test/trpcMock').mockTrpcModule());

const eo = trpcMock.engagementOpportunity;

beforeEach(() => jest.clearAllMocks());

describe('engagement opportunities', () => {
  it('calls each procedure and keeps the legacy body shape', async () => {
    eo.list.query.mockResolvedValue([{ _id: 'a' }]);
    eo.update.mutate.mockResolvedValue({ _id: 'a' });
    eo.dismiss.mutate.mockResolvedValue({ _id: 'a' });
    eo.approve.mutate.mockResolvedValue({ _id: 'a' });
    eo.sampleEmail.mutate.mockResolvedValue({ subject: 's' });
    eo.appendHistory.mutate.mockResolvedValue({ _id: 'a' });

    await expect(
      fetchEngagementOpportunities({ limit: 20, page: 1 }),
    ).resolves.toEqual({ results: [{ _id: 'a' }] });
    await expect(
      patchEngagementOpportunity('a', { status: 'sent' }),
    ).resolves.toEqual({ results: { _id: 'a' } });
    await expect(dismissEngagementOpportunity('a')).resolves.toEqual({
      results: { _id: 'a' },
    });
    await expect(fetchSampleEmail({ email: 'a@b.c' })).resolves.toEqual({
      results: { subject: 's' },
    });
    await expect(
      appendEngagementHistory('a', { note: 'n' } as never),
    ).resolves.toEqual({ results: { _id: 'a' } });

    expect(eo.update.mutate).toHaveBeenCalledWith({
      idOrSlug: 'a',
      data: { status: 'sent' },
    });
    expect(eo.dismiss.mutate).toHaveBeenCalledWith({ id: 'a' });
    await expect(
      approveEngagementOpportunity('a', { subject: 's' }),
    ).resolves.toEqual({ results: { _id: 'a' } });
    expect(eo.approve.mutate).toHaveBeenCalledWith({ id: 'a', subject: 's' });
    expect(eo.sampleEmail.mutate).toHaveBeenCalledWith({ email: 'a@b.c' });
    expect(eo.appendHistory.mutate).toHaveBeenCalledWith({
      id: 'a',
      note: 'n',
    });
  });
});
