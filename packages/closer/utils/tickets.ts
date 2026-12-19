import { useState } from 'react';

import { List, fromJS } from 'immutable';

import type { Ticket, TicketStatus, TicketWithEvent } from '../types/ticket';
import { throwApiError, trpc, trpcFor } from './trpc';

// The store filters the event pages send: one event's tickets, optionally by status.
export type TicketFilter = {
  where: { event?: string; status?: string | { $in: string[] } };
  limit?: number;
  page?: number;
};

const toEventInput = ({ where }: TicketFilter) => {
  const { event = '', status } = where;
  if (status === undefined) return { event };
  return {
    event,
    statuses: typeof status === 'string' ? [status] : status.$in,
  };
};

// The API lets only these roles filter tickets by status.
const TICKET_STAFF_ROLES = ['admin', 'space-host', 'steward', 'event-creator'];

export const isTicketStaff = (roles: string[] = []) =>
  roles.some((role) => TICKET_STAFF_ROLES.includes(role));

const clientFor = (token: string | undefined) =>
  token ? trpcFor(token) : trpc;

// The event's ticket list and count, held in local state as Immutable.
export const useEventTickets = (
  listFilter: TicketFilter,
  countFilter: TicketFilter | null,
) => {
  const [trpcTickets, setTrpcTickets] = useState<{
    key: string;
    tickets: List<any>;
  }>();
  const [trpcCount, setTrpcCount] = useState<{ key: string; count: number }>();
  const listKey = JSON.stringify(listFilter);
  const countKey = JSON.stringify(countFilter);

  // Both reads resolve on failure, as the store's do; a failure keeps what this filter had.
  const loadTickets = async () => {
    const { limit, page } = listFilter;
    const results = await trpc.ticket.list
      .query({
        ...toEventInput(listFilter),
        ...(limit !== undefined && { limit }),
        ...(page !== undefined && { page }),
        sortBy: '-created',
      })
      .catch(() => null);
    if (results) {
      setTrpcTickets({ key: listKey, tickets: fromJS(results) as List<any> });
    }
  };

  // No count filter, no request: the count stays unset.
  const loadCount = async () => {
    if (!countFilter) return;
    const count = await trpc.ticket.count
      .query(toEventInput(countFilter))
      .catch(() => null);
    if (count !== null) setTrpcCount({ key: countKey, count });
  };

  return {
    tickets: trpcTickets?.key === listKey ? trpcTickets.tickets : undefined,
    count: trpcCount?.key === countKey ? trpcCount.count : undefined,
    loadTickets,
    loadCount,
  };
};

// The caller's own tickets, newest first.
export const getMyTickets = async (params?: {
  event?: string;
  status?: TicketStatus;
  limit?: number;
}): Promise<Ticket[]> => {
  const results = await trpc.ticket.mine.query(params).catch(throwApiError);
  return results as Ticket[];
};

// The ticket modal's read; it has no `refundQuote`, which the modal never reads.
export const getTicket = async (ticketId: string): Promise<TicketWithEvent> => {
  const result = await trpc.ticket.get
    .query({ id: ticketId })
    .catch(throwApiError);
  return result as unknown as TicketWithEvent;
};

// The ticket page's read, as the viewer.
export const fetchTicketWithRefundQuote = async (
  ticketId: string,
  token: string | undefined,
): Promise<Partial<TicketWithEvent>> => {
  const read = await clientFor(token)
    .ticket.get.query({ id: ticketId })
    .catch(throwApiError);
  return read as unknown as TicketWithEvent;
};

// The invoice's ticket read; served to the holder and staff only.
export const fetchInvoiceTicket = async (
  ticketId: string,
  token: string | undefined,
): Promise<Ticket> => {
  const { ticket } = await clientFor(token)
    .ticket.get.query({ id: ticketId })
    .catch(throwApiError);
  return ticket as Ticket;
};

// The profile's list of a member's event tickets.
export const fetchTicketsByCreator = async (
  userId: string,
  statuses: TicketStatus[],
  limit: number,
): Promise<Ticket[] | undefined> => {
  const results = await trpc.ticket.byCreator
    .query({ userId, statuses, limit })
    .catch(throwApiError);
  return results as Ticket[];
};
