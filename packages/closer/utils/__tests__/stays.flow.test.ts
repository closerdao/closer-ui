import { TRPCClientError } from '@trpc/client';

import { trpcForMock, trpcMock } from '../../test/trpcMock';
import * as stays from '../stays.api';
import { trpcFor } from '../trpc';

jest.mock('../trpc', () => require('../../test/trpcMock').mockTrpcModule());

const proc = trpcMock.stay;

const stay = { _id: 's1', status: 'paid' };

type Case = {
  name: string;
  call: () => Promise<unknown>;
  procedure: jest.Mock;
  input: unknown;
  result?: unknown;
  expected?: unknown;
};

const cases: Case[] = [
  {
    name: 'createStay',
    call: () => stays.createStay({ start: 'a', end: 'b' } as never),
    procedure: proc.create.mutate,
    input: { start: 'a', end: 'b' },
  },
  {
    name: 'getStay',
    call: () => stays.getStay('s1'),
    procedure: proc.get.query,
    input: { id: 's1' },
  },
  {
    name: 'createAdminStay',
    call: () =>
      stays.createAdminStay({
        listingId: 'l',
        start: 'a',
        end: 'b',
        adults: 1,
      }),
    procedure: proc.adminCreate.mutate,
    input: { listingId: 'l', start: 'a', end: 'b', adults: 1 },
  },
  {
    name: 'updateStayOptions',
    call: () => stays.updateStayOptions('s1', { message: 'hi' }),
    procedure: proc.setOptions.mutate,
    input: { id: 's1', message: 'hi' },
  },
  {
    name: 'setStayPaymentMethod',
    call: () => stays.setStayPaymentMethod('s1', { method: 'fiat' } as never),
    procedure: proc.setPaymentMethod.mutate,
    input: { id: 's1', method: 'fiat' },
  },
  {
    name: 'quoteStay',
    call: () => stays.quoteStay('s1', { adults: 2 }),
    procedure: proc.quote.mutate,
    input: { id: 's1', adults: 2 },
  },
  {
    name: 'submitStay',
    call: () => stays.submitStay('s1'),
    procedure: proc.submit.mutate,
    input: { id: 's1' },
  },
  {
    name: 'cancelStay',
    call: () => stays.cancelStay('s1'),
    procedure: proc.cancel.mutate,
    input: { id: 's1' },
    result: { booking: stay, refund: null },
  },
  {
    name: 'proposeStayModification',
    call: () => stays.proposeStayModification('s1', { adults: 2 }),
    procedure: proc.proposeChange.mutate,
    input: { id: 's1', adults: 2 },
    result: { booking: stay },
    expected: stay,
  },
  {
    name: 'getStayModification',
    call: () => stays.getStayModification('s1'),
    procedure: proc.pendingChange.query,
    input: { id: 's1' },
    result: { pendingModification: { quote: 1 } },
    expected: { quote: 1 },
  },
  {
    name: 'confirmStayModification',
    call: () => stays.confirmStayModification('s1', 'why'),
    procedure: proc.confirmChange.mutate,
    input: { id: 's1', reason: 'why' },
    result: { booking: stay, refund: { x: 1 } },
    expected: { stay, refund: { x: 1 } },
  },
  {
    name: 'approveStayModification',
    call: () => stays.approveStayModification('s1', 'ok'),
    procedure: proc.approveChange.mutate,
    input: { id: 's1', reason: 'ok' },
    result: { booking: stay },
    expected: stay,
  },
  {
    name: 'discardStayModification',
    call: () => stays.discardStayModification('s1'),
    procedure: proc.discardChange.mutate,
    input: { id: 's1' },
    result: { booking: stay },
    expected: stay,
  },
  {
    name: 'releaseStayModification',
    call: () => stays.releaseStayModification('s1', 'stuck'),
    procedure: proc.releaseChange.mutate,
    input: { id: 's1', reason: 'stuck' },
    result: { booking: stay },
    expected: stay,
  },
  {
    name: 'addStayGuest',
    call: () => stays.addStayGuest('s1', 'u1'),
    procedure: proc.addGuest.mutate,
    input: { id: 's1', userId: 'u1' },
  },
  {
    name: 'removeStayGuest',
    call: () => stays.removeStayGuest('s1', 'u1'),
    procedure: proc.removeGuestById.mutate,
    input: { id: 's1', userId: 'u1' },
  },
  {
    name: 'approveStayRequest',
    call: () => stays.approveStayRequest('s1', 'ok'),
    procedure: proc.approve.mutate,
    input: { id: 's1', reason: 'ok' },
  },
  {
    name: 'rejectStayRequest',
    call: () => stays.rejectStayRequest('s1', 'no'),
    procedure: proc.reject.mutate,
    input: { id: 's1', reason: 'no' },
  },
  {
    name: 'setStayStatus',
    call: () => stays.setStayStatus('s1', 'pending', 'confirmed', 'r'),
    procedure: proc.setStatus.mutate,
    input: { id: 's1', from: 'pending', status: 'confirmed', reason: 'r' },
  },
  {
    name: 'sendStayToFriends (string)',
    call: () => stays.sendStayToFriends('s1', 'a@x.io, b@x.io'),
    procedure: proc.sendToFriend.mutate,
    input: { id: 's1', friendEmails: ['a@x.io', 'b@x.io'] },
    result: { emailsSent: 2 },
  },
  {
    name: 'sendStayToFriends (none)',
    call: () => stays.sendStayToFriends('s1'),
    procedure: proc.sendToFriend.mutate,
    input: { id: 's1' },
    result: { emailsSent: 0 },
  },
  {
    name: 'claimStayAsFriend',
    call: () => stays.claimStayAsFriend('s1'),
    procedure: proc.claimAsFriend.mutate,
    input: { id: 's1' },
  },
  {
    name: 'checkInStay',
    call: () => stays.checkInStay('s1'),
    procedure: proc.checkIn.mutate,
    input: { id: 's1' },
  },
  {
    name: 'checkOutStay',
    call: () => stays.checkOutStay('s1'),
    procedure: proc.checkOut.mutate,
    input: { id: 's1' },
  },
];

describe('stay flow helpers', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it.each(cases)('$name calls its stay procedure', async (c) => {
    const result = c.result ?? stay;
    c.procedure.mockResolvedValue(result);

    const out = await c.call();

    expect(c.procedure).toHaveBeenCalledWith(c.input);
    expect(out).toEqual(c.expected ?? result);
  });

  it('maps a procedure error to the legacy error shape', async () => {
    proc.approve.mutate.mockRejectedValue(
      new TRPCClientError(
        'Only pending stays can be approved (current: paid).',
        {
          result: { error: { data: { code: 'BAD_REQUEST', httpStatus: 400 } } },
        } as never,
      ),
    );

    await expect(stays.approveStayRequest('s1', 'ok')).rejects.toMatchObject({
      response: {
        data: { error: 'Only pending stays can be approved (current: paid).' },
      },
    });
  });

  it('reads a stay on the server render with the request token', async () => {
    trpcForMock.stay.get.query.mockResolvedValue(stay);

    await stays.getStay('s1', 'tok');

    expect(trpcFor).toHaveBeenCalledWith('tok');
    expect(trpcForMock.stay.get.query).toHaveBeenCalledWith({ id: 's1' });
    expect(proc.get.query).not.toHaveBeenCalled();
  });
});
