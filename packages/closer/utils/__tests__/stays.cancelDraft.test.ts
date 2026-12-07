import { TRPCClientError } from '@trpc/client';

import { parseMessageFromError } from '../common';
import { deleteDraftStay } from '../stays.api';
import { trpc } from '../trpc';

jest.mock('../trpc', () => ({
  ...jest.requireActual('../trpc'),
  trpc: { booking: { removeDraft: { mutate: jest.fn() } } },
}));

const removeDraft = (
  trpc as unknown as { booking: { removeDraft: { mutate: jest.Mock } } }
).booking.removeDraft.mutate;

describe('cancelling a draft stay', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('with tRPC', () => {
    it('deletes the draft through booking.removeDraft', async () => {
      removeDraft.mockResolvedValue({ deleted: true });

      await deleteDraftStay('stay_1');

      expect(removeDraft).toHaveBeenCalledWith({ id: 'stay_1' });
    });

    it('rejects when nothing was deleted', async () => {
      removeDraft.mockResolvedValue({ deleted: false });

      const error = await deleteDraftStay('stay_1').catch((e: unknown) => e);
      expect(parseMessageFromError(error)).toBe('Booking not found');
    });

    it('rejects with the API message for a stay that is no draft', async () => {
      removeDraft.mockRejectedValue(
        new TRPCClientError('Only a draft stay can be deleted.', {
          result: {
            error: {
              message: 'Only a draft stay can be deleted.',
              code: -32600,
              data: { code: 'BAD_REQUEST', httpStatus: 400, zodError: null },
            },
          },
        }),
      );

      const error = await deleteDraftStay('stay_1').catch((e: unknown) => e);
      expect(parseMessageFromError(error)).toBe(
        'Only a draft stay can be deleted.',
      );
    });
  });
});
