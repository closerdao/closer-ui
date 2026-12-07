import { AMBASSADOR_ROLE } from '../constants/village.constants';
import { User } from '../contexts/auth/types';
import {
  Lead,
  LeadActionsVocabulary,
  LeadCall,
  LeadCallPatch,
  LeadContactParams,
  LeadContactResult,
  LeadCounts,
  LeadEmailBatchParams,
  LeadEmailBatchResult,
  LeadEmailPreview,
  LeadFitCheck,
  LeadInviteResult,
  LeadProgramKey,
  LeadQualification,
  LeadQualificationKey,
  LeadStartResult,
  LeadsBoardParams,
} from '../types/lead';
import { fitCheckFromResponse, leadsFromResponse } from './leads.helpers';
import { throwApiError, trpc } from './trpc';
import { fetchUsersWhere } from './users';
import { approveVillage } from './village.utils';

// update, emailDraft and sendEmail return the bare payload; callers parse legacy's `{ results }`.
const wrap = <T>(results: T) => ({ results });

/**
 * Roles offered in the owner picker. Ambassadors do the calls; team and admin
 * are here so a manager can hold a lead themselves rather than parking it.
 */
export const LEAD_OWNER_ROLES = [AMBASSADOR_ROLE, 'team', 'admin'];

/** One lead by id. Used when a deep link points at a row the page has not loaded. */
export async function fetchLead(id: string): Promise<Lead | null> {
  try {
    const data = await trpc.lead.get.query({ id });
    const raw = data?.results ?? data;
    const result = Array.isArray(raw) ? raw[0] : raw;
    return result && typeof result === 'object' && result._id
      ? (result as Lead)
      : null;
  } catch {
    return null;
  }
}

/** Drops empty values so the API applies its defaults instead of filtering on ''. */
function dropEmpty(params: Record<string, unknown>): Record<string, unknown> {
  return Object.fromEntries(
    Object.entries(params).filter(
      ([, value]) => value !== undefined && value !== null && value !== '',
    ),
  );
}

/**
 * The board, already scoped by the API: a manager gets everything, anyone else
 * gets the leads assigned to them. Errors are thrown rather than swallowed so
 * the page can tell "no leads" apart from "the request failed".
 */
export async function fetchLeadsBoard(
  params: LeadsBoardParams,
): Promise<{ rows: Lead[]; total: number }> {
  const input = dropEmpty(params as unknown as Record<string, unknown>);
  return leadsFromResponse(
    await trpc.lead.list.query(input).catch(throwApiError),
  );
}

/**
 * How many leads sit behind each tab. Its own endpoint rather than five board
 * reads, so the badges cost one request and are scoped exactly like the
 * listing. Decorative: a failure leaves the tabs unlabelled, never the board
 * empty, so the caller is handed an empty map instead of an error.
 */
export async function fetchLeadsCounts(
  params: Pick<LeadsBoardParams, 'q' | 'managedBy'> = {},
): Promise<LeadCounts> {
  try {
    const input = dropEmpty(params as unknown as Record<string, unknown>);
    const data = await trpc.lead.counts.query(input);
    const body = data?.results ?? data;
    if (!body || typeof body !== 'object') return {};
    return Object.fromEntries(
      Object.entries(body as Record<string, unknown>)
        .map(([key, value]) => [key, Number(value)] as const)
        .filter(([, value]) => Number.isFinite(value)),
    );
  } catch {
    return {};
  }
}

export async function patchLead(
  id: string,
  payload: Record<string, unknown>,
): Promise<Lead | null> {
  const data: any = wrap(
    await trpc.lead.update.mutate({ id, data: payload }).catch(throwApiError),
  );
  return (data?.results as Lead) ?? null;
}

/**
 * Answers one or more of the match criteria. The API merges over what is
 * stored, so a single answer can be sent on its own; `null` clears one.
 */
export async function setLeadQualification(
  id: string,
  answers: Partial<Record<LeadQualificationKey, boolean | null>> & {
    note?: string;
  },
): Promise<LeadQualification | null> {
  const lead = await patchLead(id, { qualification: answers });
  return lead?.qualification ?? null;
}

/**
 * Books the call, marks it done or saves its transcript. The API merges over
 * the stored call, so each of the three can be sent on its own.
 */
export async function setLeadCall(
  id: string,
  call: LeadCallPatch,
): Promise<LeadCall | null> {
  const lead = await patchLead(id, { call });
  return lead?.call ?? null;
}

/**
 * Logs a contact and, with `send`, emails: the owner invite or a lead
 * template. The API refuses a send the lead should not get (ruled out,
 * already sent, no address) with a message worth showing as is.
 */
export async function contactLead(
  id: string,
  params: LeadContactParams,
): Promise<LeadContactResult> {
  const data: any = await trpc.lead.contact
    .mutate({
      id,
      ...params,
    })
    .catch(throwApiError);
  const contact = data?.contact ?? {};
  return {
    lead: (data?.results as Lead) ?? null,
    channel: contact.channel,
    sent: contact.sent ?? null,
  };
}

/**
 * "Start conversation": the caller takes the lead and its application, the
 * application moves to `conversation`, and the contact date is stamped. One
 * click, nothing sent.
 */
export async function startLeadConversation(
  id: string,
): Promise<LeadStartResult> {
  const data: any = await trpc.lead.start.mutate({ id }).catch(throwApiError);
  return {
    lead: (data?.results as Lead) ?? null,
    claimed: data?.started?.claimed,
    owner: data?.started?.owner,
  };
}

/**
 * The same from an application the nightly sync has not built a lead for
 * yet: the API creates the lead first. Managers only.
 */
export async function startConversationFromApplication(
  applicationId: string,
): Promise<LeadStartResult> {
  const data: any = await trpc.lead.startBatch
    .mutate({ applicationId })
    .catch(throwApiError);
  return {
    lead: (data?.results as Lead) ?? null,
    claimed: data?.started?.claimed,
    owner: data?.started?.owner,
  };
}

/**
 * Invites the lead into a program: `closer` or `oasa_fund`. The API stamps
 * the decision (on the village too, for the fund) and sends the program's
 * email; a send that could not go is reported as `sendError` rather than
 * thrown, because the decision stood regardless.
 */
export async function inviteLeadToProgram(
  id: string,
  program: LeadProgramKey,
  text: { message?: string; subject?: string } = {},
): Promise<LeadInviteResult> {
  const body = { program, ...dropEmpty(text) };
  const data: any = await trpc.lead.invite
    .mutate({
      id,
      ...body,
    })
    .catch(throwApiError);
  const invited = data?.invited ?? {};
  return {
    lead: (data?.results as Lead) ?? null,
    program: invited.program,
    sent: invited.sent ?? null,
    sendError: invited.sendError ?? null,
  };
}

/** Puts the lead's draft village on the map. The village route does the work. */
export async function publishLeadVillage(villageId: string): Promise<void> {
  await approveVillage(villageId);
}

/** Re-runs the enrichment job for one lead. Admin and team only. */
export async function enrichLead(id: string): Promise<void> {
  await trpc.lead.enrich.mutate({ id }).catch(throwApiError);
}

/** Rebuilds the links between leads and the records they point at. */
export async function syncLeads(): Promise<void> {
  await trpc.lead.sync.mutate({}).catch(throwApiError);
}

/**
 * The village's fit check with the explanation behind the verdict. Read on
 * demand when a card opens; a failure leaves the card with the bare verdict
 * rather than breaking the board.
 */
export async function fetchVillageFit(
  villageId: string,
): Promise<LeadFitCheck | null> {
  try {
    const data = await trpc.lead.fit.query({ id: villageId });
    return fitCheckFromResponse(data);
  } catch {
    return null;
  }
}

async function fetchUsers(where: Record<string, unknown>): Promise<User[]> {
  try {
    return await fetchUsersWhere(where);
  } catch {
    // The picker is an affordance, not the page — a failure leaves it empty.
    return [];
  }
}

export async function fetchLeadOwnerCandidates(): Promise<User[]> {
  return fetchUsers({ roles: { $in: LEAD_OWNER_ROLES } });
}

/** Resolves owner ids into users so the board can name them. */
export async function fetchLeadOwners(ids: string[]): Promise<User[]> {
  if (ids.length === 0) return [];
  return fetchUsers({ _id: { $in: ids } });
}

/**
 * The action vocabulary — statuses, channels and email templates — so the
 * page never hard-codes an enum the API owns. Readable by anyone.
 */
export async function fetchLeadActions(): Promise<LeadActionsVocabulary> {
  const data = await trpc.lead.actions.query().catch(throwApiError);
  const body = data?.results ?? data;
  return body && typeof body === 'object'
    ? (body as LeadActionsVocabulary)
    : {};
}

/**
 * Who would get the template and the email as one of them would see it. The
 * same parameters as the send, so what is previewed is what goes out.
 */
export async function previewLeadEmail(
  params: LeadEmailBatchParams,
): Promise<LeadEmailPreview> {
  const data = wrap(
    await trpc.lead.emailDraft
      .query(dropEmpty(params as unknown as Record<string, unknown>))
      .catch(throwApiError),
  );
  return (data?.results as LeadEmailPreview) ?? {};
}

/**
 * Sends the template to every lead who has not had it. The API excludes anyone
 * already sent it, so calling again is safe until `candidates` is 0.
 */
export async function sendLeadEmail(
  params: LeadEmailBatchParams,
): Promise<LeadEmailBatchResult> {
  // `sampleId` picks who the preview renders; it means nothing to a send.
  const { leadIds, sampleId: _sampleId, ...rest } = params;
  const body = {
    ...dropEmpty(rest as Record<string, unknown>),
    ...(leadIds?.length ? { leadIds } : {}),
  };
  const data = wrap(
    await trpc.lead.sendEmail.mutate(body).catch(throwApiError),
  );
  return (data?.results as LeadEmailBatchResult) ?? {};
}
