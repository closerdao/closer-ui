import type { NextApiRequest } from 'next';

import type { EmailTemplate } from '../types/emailTemplate';
import { getBearerToken } from './authHeaders.helpers';
import { throwApiError, trpc, trpcFor } from './trpc';

// A server render gets its own client with the cookie token; the browser's shared one cannot see it.
const clientFor = (req?: NextApiRequest) =>
  req ? trpcFor(getBearerToken(req)) : trpc;

export const fetchEmailTemplates = async (
  limit: number,
  req?: NextApiRequest,
): Promise<EmailTemplate[]> => {
  const results = await clientFor(req)
    .emailTemplate.list.query({ limit })
    .catch(throwApiError);
  return results as EmailTemplate[];
};

// The editor page treats a failed variables read as no variables.
export const fetchEmailTemplateVariables = async (
  req?: NextApiRequest,
): Promise<string[]> => {
  return clientFor(req)
    .emailTemplate.variables.query()
    .catch(() => []);
};

export const updateEmailTemplate = async (
  slug: string,
  data: Partial<EmailTemplate>,
): Promise<void> => {
  await trpc.emailTemplate.update
    .mutate({ idOrSlug: slug, data })
    .catch(throwApiError);
};

// Returns the HTML; `sendToMe` also mails it to the caller.
export const renderEmailTemplate = async (
  slug: string,
  templateData: Record<string, unknown>,
  sendToMe: boolean,
): Promise<string> => {
  const res = await trpc.emailTemplate.render
    .mutate({ templateId: slug, templateData, sendToMe })
    .catch(throwApiError);
  return res.html;
};
