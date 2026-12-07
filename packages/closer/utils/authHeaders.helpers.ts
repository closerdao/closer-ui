import type { NextApiRequest } from 'next';

export function getBearerToken(req?: NextApiRequest): string | undefined {
  return req?.cookies?.access_token;
}
