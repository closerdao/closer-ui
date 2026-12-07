import type {
  TicketAvailability,
  TicketCancelResult,
  TicketConfirmResult,
  TicketInitRequest,
  TicketInitResult,
  TicketQuote,
  TicketQuoteRequest,
} from '../types/ticket';
import { throwApiError, trpc } from './trpc';

/**
 * `GET /tickets/event/:id/availability` — public, so the event page can call it
 * before anyone signs in. Accepts an event id or a slug.
 */
export const getEventTicketAvailability = async (
  eventIdOrSlug: string,
): Promise<TicketAvailability> => {
  const result = await trpc.ticket.availability
    .query({ id: eventIdOrSlug })
    .catch(throwApiError);
  return result as unknown as TicketAvailability;
};

/**
 * Prices a purchase without creating anything. The client never computes money
 * itself — whatever this returns is the total the guest is shown.
 */
export const quoteTicket = async (
  payload: TicketQuoteRequest,
): Promise<TicketQuote> => {
  const result = await trpc.ticket.quote.mutate(payload).catch(throwApiError);
  return result as unknown as TicketQuote;
};

/**
 * Creates the ticket and starts payment. The seat is held from here, not from
 * the confirm — so a guest who backs out must be cancelled, see cancelTicket.
 */
export const initTicket = async (
  payload: TicketInitRequest,
): Promise<TicketInitResult> => {
  const result = await trpc.ticket.init.mutate(payload).catch(throwApiError);
  return result as unknown as TicketInitResult;
};

/** Idempotent: an already-settled ticket answers `alreadyPaid` instead of erroring. */
export const confirmTicketCard = async (
  ticketId: string,
  paymentIntentId: string,
): Promise<TicketConfirmResult> => {
  return trpc.ticket.confirmCard
    .mutate({ id: ticketId, paymentIntentId })
    .catch(throwApiError);
};

export const confirmTicketCrypto = async (
  ticketId: string,
  txHash: string,
): Promise<TicketConfirmResult> => {
  return trpc.ticket.confirmCrypto
    .mutate({ id: ticketId, txHash })
    .catch(throwApiError);
};

/**
 * Releases the seat. A ticket that came with a stay refuses this — the stay
 * owns the money and has to be cancelled instead.
 */
export const cancelTicket = async (
  ticketId: string,
  reason?: string,
): Promise<TicketCancelResult> => {
  const result = await trpc.ticket.cancel
    .mutate({ id: ticketId, ...(reason && { reason }) })
    .catch(throwApiError);
  return result as unknown as TicketCancelResult;
};

/**
 * Abandoning a checkout leaves the seat held, so the modal gives it back on the
 * way out. Nothing the guest sees depends on this landing, and the ticket may
 * already be paid by the time they close the window, so failures stay silent.
 */
export const releaseTicketSeat = (ticketId: string): void => {
  void cancelTicket(ticketId, 'checkout abandoned').catch(() => undefined);
};
