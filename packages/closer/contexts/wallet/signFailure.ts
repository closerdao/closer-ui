export type SignFailure =
  | 'not_loaded'
  | 'no_provider'
  | 'declined'
  | 'session_gone'
  | 'not_approved'
  | 'other';

export type SignatureResult =
  | { signature: string; failure?: undefined }
  | { signature: null; failure: SignFailure };

// EIP-1193 user rejection, and WalletConnect's own.
const DECLINED_CODES = [4001, 5000];
// EIP-1193 unauthorized and unsupported method.
const NOT_APPROVED_CODES = [4100, 4200];
// WalletConnect: the wallet ended the session while the request was open.
const SESSION_ENDED_CODE = 6000;

export const getSignFailure = (error: unknown): SignFailure => {
  const { code, message } = (error ?? {}) as {
    code?: unknown;
    message?: unknown;
  };
  const text = String(message ?? '');

  if (DECLINED_CODES.includes(Number(code))) return 'declined';
  if (NOT_APPROVED_CODES.includes(Number(code))) return 'not_approved';
  if (Number(code) === SESSION_ENDED_CODE) return 'session_gone';
  // WalletConnect reports its own refusals by text alone.
  if (/session topic|recently deleted|call connect\(\)/i.test(text))
    return 'session_gone';
  if (/request\(\) (chainId|method)/.test(text)) return 'not_approved';
  if (/reject|denied|declined|cancel/i.test(text)) return 'declined';
  return 'other';
};
