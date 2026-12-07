import { TRPCClientError } from '@trpc/client';

import * as stays from '../stays.api';
import { trpc, trpcFor } from '../trpc';

const mockServerGet = jest.fn();

jest.mock('../trpc', () => {
  const mk = () => ({ mutate: jest.fn(), query: jest.fn() });
  const names = [
    'create',
    'get',
    'setOptions',
    'quote',
    'setPaymentMethod',
    'submit',
    'approve',
    'reject',
    'cancel',
    'setStatus',
    'checkIn',
    'checkOut',
    'adminCreate',
    'proposeChange',
    'pendingChange',
    'confirmChange',
    'discardChange',
    'releaseChange',
    'approveChange',
    'addGuest',
    'removeGuest',
    'sendToFriend',
    'claimAsFriend',
  ];
  const stay = Object.fromEntries(names.map((n) => [n, mk()]));
  return {
    ...jest.requireActual('../trpc'),
    trpc: { stay },
    trpcFor: jest.fn(() => ({ stay: { get: { query: mockServerGet } } })),
  };
});

const proc = trpc.stay as unknown as Record<string, Record<string, jest.Mock>>;

const stay = { _id: 's1', status: 'paid' };

type Case = {
  name: string;
  call: () => Promise<unknown>;
  procedure: string;
  kind: 'mutate' | 'query';
  input: unknown;
  result?: unknown;
  expected?: unknown;
};

const cases: Case[] = [
  {
    name: 'createStay',
    call: () => stays.createStay({ start: 'a', end: 'b' } as never),
    procedure: 'create',
    kind: 'mutate',
    input: { start: 'a', end: 'b' },
  },
  {
    name: 'getStay',
    call: () => stays.getStay('s1'),
    procedure: 'get',
    kind: 'query',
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
    procedure: 'adminCreate',
    kind: 'mutate',
    input: { listingId: 'l', start: 'a', end: 'b', adults: 1 },
  },
  {
    name: 'updateStayOptions',
    call: () => stays.updateStayOptions('s1', { message: 'hi' }),
    procedure: 'setOptions',
    kind: 'mutate',
    input: { id: 's1', message: 'hi' },
  },
  {
    name: 'setStayPaymentMethod',
    call: () => stays.setStayPaymentMethod('s1', { method: 'fiat' } as never),
    procedure: 'setPaymentMethod',
    kind: 'mutate',
    input: { id: 's1', method: 'fiat' },
  },
  {
    name: 'quoteStay',
    call: () => stays.quoteStay('s1', { adults: 2 }),
    procedure: 'quote',
    kind: 'mutate',
    input: { id: 's1', adults: 2 },
  },
  {
    name: 'submitStay',
    call: () => stays.submitStay('s1'),
    procedure: 'submit',
    kind: 'mutate',
    input: { id: 's1' },
  },
  {
    name: 'cancelStay',
    call: () => stays.cancelStay('s1'),
    procedure: 'cancel',
    kind: 'mutate',
    input: { id: 's1' },
    result: { booking: stay, refund: null },
  },
  {
    name: 'proposeStayModification',
    call: () => stays.proposeStayModification('s1', { adults: 2 }),
    procedure: 'proposeChange',
    kind: 'mutate',
    input: { id: 's1', adults: 2 },
    result: { booking: stay },
    expected: stay,
  },
  {
    name: 'getStayModification',
    call: () => stays.getStayModification('s1'),
    procedure: 'pendingChange',
    kind: 'query',
    input: { id: 's1' },
    result: { pendingModification: { quote: 1 } },
    expected: { quote: 1 },
  },
  {
    name: 'confirmStayModification',
    call: () => stays.confirmStayModification('s1', 'why'),
    procedure: 'confirmChange',
    kind: 'mutate',
    input: { id: 's1', reason: 'why' },
    result: { booking: stay, refund: { x: 1 } },
    expected: { stay, refund: { x: 1 } },
  },
  {
    name: 'approveStayModification',
    call: () => stays.approveStayModification('s1', 'ok'),
    procedure: 'approveChange',
    kind: 'mutate',
    input: { id: 's1', reason: 'ok' },
    result: { booking: stay },
    expected: stay,
  },
  {
    name: 'discardStayModification',
    call: () => stays.discardStayModification('s1'),
    procedure: 'discardChange',
    kind: 'mutate',
    input: { id: 's1' },
    result: { booking: stay },
    expected: stay,
  },
  {
    name: 'releaseStayModification',
    call: () => stays.releaseStayModification('s1', 'stuck'),
    procedure: 'releaseChange',
    kind: 'mutate',
    input: { id: 's1', reason: 'stuck' },
    result: { booking: stay },
    expected: stay,
  },
  {
    name: 'addStayGuest',
    call: () => stays.addStayGuest('s1', 'u1'),
    procedure: 'addGuest',
    kind: 'mutate',
    input: { id: 's1', userId: 'u1' },
  },
  {
    name: 'removeStayGuest',
    call: () => stays.removeStayGuest('s1', 'u1'),
    procedure: 'removeGuest',
    kind: 'mutate',
    input: { id: 's1' },
  },
  {
    name: 'approveStayRequest',
    call: () => stays.approveStayRequest('s1', 'ok'),
    procedure: 'approve',
    kind: 'mutate',
    input: { id: 's1', reason: 'ok' },
  },
  {
    name: 'rejectStayRequest',
    call: () => stays.rejectStayRequest('s1', 'no'),
    procedure: 'reject',
    kind: 'mutate',
    input: { id: 's1', reason: 'no' },
  },
  {
    name: 'setStayStatus',
    call: () => stays.setStayStatus('s1', 'pending', 'confirmed', 'r'),
    procedure: 'setStatus',
    kind: 'mutate',
    input: { id: 's1', from: 'pending', status: 'confirmed', reason: 'r' },
  },
  {
    name: 'sendStayToFriends (string)',
    call: () => stays.sendStayToFriends('s1', 'a@x.io, b@x.io'),
    procedure: 'sendToFriend',
    kind: 'mutate',
    input: { id: 's1', friendEmails: ['a@x.io', 'b@x.io'] },
    result: { emailsSent: 2 },
  },
  {
    name: 'sendStayToFriends (none)',
    call: () => stays.sendStayToFriends('s1'),
    procedure: 'sendToFriend',
    kind: 'mutate',
    input: { id: 's1' },
    result: { emailsSent: 0 },
  },
  {
    name: 'claimStayAsFriend',
    call: () => stays.claimStayAsFriend('s1'),
    procedure: 'claimAsFriend',
    kind: 'mutate',
    input: { id: 's1' },
  },
  {
    name: 'checkInStay',
    call: () => stays.checkInStay('s1'),
    procedure: 'checkIn',
    kind: 'mutate',
    input: { id: 's1' },
  },
  {
    name: 'checkOutStay',
    call: () => stays.checkOutStay('s1'),
    procedure: 'checkOut',
    kind: 'mutate',
    input: { id: 's1' },
  },
];

describe('stay flow helpers', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it.each(cases)('$name calls the procedure with the group on', async (c) => {
    const result = c.result ?? stay;
    proc[c.procedure][c.kind].mockResolvedValue(result);

    const out = await c.call();

    expect(proc[c.procedure][c.kind]).toHaveBeenCalledWith(c.input);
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
    mockServerGet.mockResolvedValue(stay);

    await stays.getStay('s1', 'tok');

    expect(trpcFor).toHaveBeenCalledWith('tok');
    expect(mockServerGet).toHaveBeenCalledWith({ id: 's1' });
    expect(proc.get.query).not.toHaveBeenCalled();
  });
});
