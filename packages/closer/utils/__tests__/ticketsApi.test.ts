import {
  cancelTicket,
  confirmTicketCard,
  confirmTicketCrypto,
  getEventTicketAvailability,
  initTicket,
  quoteTicket,
} from '../tickets.api';
import { trpc } from '../trpc';

jest.mock('../trpc', () => ({
  ...jest.requireActual('../trpc'),
  trpc: {
    ticket: {
      availability: { query: jest.fn() },
      quote: { mutate: jest.fn() },
      init: { mutate: jest.fn() },
      confirmCard: { mutate: jest.fn() },
      confirmCrypto: { mutate: jest.fn() },
      cancel: { mutate: jest.fn() },
    },
  },
}));

const ticket = trpc.ticket as unknown as Record<
  string,
  { query?: jest.Mock; mutate?: jest.Mock }
>;

const request = { eventId: 'e1', quantity: 1 } as never;

beforeEach(() => jest.clearAllMocks());

describe('on tRPC', () => {
  it('calls the procedures', async () => {
    ticket.availability.query!.mockResolvedValue('a');
    ticket.quote.mutate!.mockResolvedValue('q');
    ticket.init.mutate!.mockResolvedValue('i');
    ticket.confirmCard.mutate!.mockResolvedValue('c');
    ticket.cancel.mutate!.mockResolvedValue('x');

    await expect(getEventTicketAvailability('e1')).resolves.toBe('a');
    await expect(quoteTicket(request)).resolves.toBe('q');
    await expect(initTicket(request)).resolves.toBe('i');
    await expect(confirmTicketCard('t1', 'pi_1')).resolves.toBe('c');
    await expect(cancelTicket('t1', 'changed plans')).resolves.toBe('x');
    await cancelTicket('t1');

    expect(ticket.availability.query).toHaveBeenCalledWith({ id: 'e1' });
    expect(ticket.quote.mutate).toHaveBeenCalledWith(request);
    expect(ticket.init.mutate).toHaveBeenCalledWith(request);
    expect(ticket.confirmCard.mutate).toHaveBeenCalledWith({
      id: 't1',
      paymentIntentId: 'pi_1',
    });
    expect(ticket.cancel.mutate!.mock.calls).toEqual([
      [{ id: 't1', reason: 'changed plans' }],
      [{ id: 't1' }],
    ]);
  });

  it('confirms a crypto payment through the procedure', async () => {
    ticket.confirmCrypto.mutate!.mockResolvedValue('c');
    await expect(confirmTicketCrypto('t1', '0xabc')).resolves.toBe('c');
    expect(ticket.confirmCrypto.mutate).toHaveBeenCalledWith({
      id: 't1',
      txHash: '0xabc',
    });
  });

  it('rethrows a failure as the axios error the pages read', async () => {
    const { TRPCClientError } = jest.requireActual('@trpc/client');
    ticket.init.mutate!.mockRejectedValue(
      new TRPCClientError('Sold out', {
        result: {
          error: {
            message: 'Sold out',
            code: -32600,
            data: { code: 'BAD_REQUEST', httpStatus: 400, zodError: null },
          },
        },
      }),
    );
    await expect(initTicket(request)).rejects.toMatchObject({
      response: { status: 400, data: { error: 'Sold out' } },
    });
  });
});
