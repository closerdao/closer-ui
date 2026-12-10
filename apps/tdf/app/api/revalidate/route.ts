import { revalidateTag } from 'next/cache';

import { VILLAGE_TAG } from '../../_lib/server';

// The API calls this after an admin saves config or publishes a page.
export async function POST(request: Request) {
  const secret = process.env.REVALIDATE_SECRET;
  if (!secret || request.headers.get('x-revalidate-secret') !== secret) {
    return new Response('Unauthorized', { status: 401 });
  }
  revalidateTag(VILLAGE_TAG, { expire: 0 });
  return Response.json({ revalidated: VILLAGE_TAG });
}
