import {
  applyForResidency,
  approveResidency,
  cancelResidency,
  fetchResidencyAgreements,
} from '../residencies';
import { trpc } from '../trpc';

jest.mock('../trpc', () => ({
  ...jest.requireActual('../trpc'),
  trpc: {
    residency: {
      list: { query: jest.fn() },
      submitApplication: { mutate: jest.fn() },
      approve: { mutate: jest.fn() },
      cancel: { mutate: jest.fn() },
    },
  },
}));

const list = trpc.residency.list.query as unknown as jest.Mock;
const apply = trpc.residency.submitApplication.mutate as unknown as jest.Mock;
const approve = trpc.residency.approve.mutate as unknown as jest.Mock;
const cancel = trpc.residency.cancel.mutate as unknown as jest.Mock;

const agreement = { _id: 'r1', status: 'pending' };

beforeEach(() => {
  jest.clearAllMocks();
});

it('lists through residency.list on tRPC', async () => {
  list.mockResolvedValue([agreement]);

  await expect(fetchResidencyAgreements({ limit: 50 })).resolves.toEqual([
    agreement,
  ]);

  expect(list).toHaveBeenCalledWith({ limit: 50 });
});

const submission = { stay: { listing: 'l1' } } as any;
const result = { agreement, stay: null };

it('applies through residency.submitApplication on tRPC', async () => {
  apply.mockResolvedValue(agreement);

  await expect(applyForResidency(submission)).resolves.toEqual(agreement);

  expect(apply).toHaveBeenCalledWith(submission);
});

it('approves through residency.approve on tRPC', async () => {
  approve.mockResolvedValue(result);

  await expect(approveResidency('r1')).resolves.toEqual(result);

  expect(approve).toHaveBeenCalledWith({ id: 'r1' });
});

it('cancels through residency.cancel on tRPC', async () => {
  cancel.mockResolvedValue(result);

  await expect(cancelResidency('r1', 'moving on')).resolves.toEqual(result);
  await cancelResidency('r1');

  expect(cancel).toHaveBeenNthCalledWith(1, { id: 'r1', reason: 'moving on' });
  expect(cancel).toHaveBeenNthCalledWith(2, { id: 'r1' });
});
