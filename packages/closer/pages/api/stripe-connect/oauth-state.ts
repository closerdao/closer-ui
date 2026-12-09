import crypto from 'crypto';
import type { NextApiRequest, NextApiResponse } from 'next';

import {
  STRIPE_CONNECT_OAUTH_RETURN_TO_COOKIE,
  STRIPE_CONNECT_OAUTH_STATE_COOKIE,
} from '../../../constants/shared.constants';
import { requestOrigin } from '../../../utils/stripeConnectOAuth';
import { resolveStripeConnectReturnTo } from '../../../utils/stripeConnectReturnTo';

const MAX_AGE_SEC = 600;

type SuccessBody = { state: string };
type ErrorBody = { error: string };

// Secure in every env: browsers accept it on http://localhost, and the __Host- name needs it.
const buildCookie = (name: string, value: string): string =>
  `${name}=${encodeURIComponent(value)}; Path=/; Max-Age=${MAX_AGE_SEC}; HttpOnly; SameSite=Lax; Secure`;

export const createStripeConnectOAuthStateHandler =
  ({ stateWithOrigin = false }: { stateWithOrigin?: boolean } = {}) =>
  (req: NextApiRequest, res: NextApiResponse<SuccessBody | ErrorBody>) => {
    if (req.method !== 'POST') {
      return res.status(405).json({ error: 'Method not allowed' });
    }

    const nonce = crypto.randomBytes(32).toString('base64url');
    const origin = requestOrigin(req);
    if (stateWithOrigin && !origin) {
      return res.status(400).json({ error: 'Missing host' });
    }
    const state = stateWithOrigin ? `${nonce}.${origin}` : nonce;
    const returnTo = resolveStripeConnectReturnTo(
      typeof req.body?.returnTo === 'string' ? req.body.returnTo : undefined,
    );

    res.setHeader('Set-Cookie', [
      buildCookie(STRIPE_CONNECT_OAUTH_STATE_COOKIE, state),
      buildCookie(STRIPE_CONNECT_OAUTH_RETURN_TO_COOKIE, returnTo),
    ]);
    return res.status(200).json({ state });
  };

export default createStripeConnectOAuthStateHandler();
