import {
  type TRPCClient,
  type TRPCClientError,
  type TRPCLink,
  createTRPCClient,
  httpBatchLink,
} from '@trpc/client';
import { observable } from '@trpc/server/observable';

import type { AppRouter } from '../api/router';
import { doRefresh, notifySessionInvalid } from './authRefresh';
import { getAccessToken } from './authStorage';
import {
  ensureInteractionSession,
  getStoredInteractionSessionKey,
  refreshInteractionSession,
} from './interactionSession';
import { trackEvent } from './posthog';

export {
  throwApiError,
  throwApiErrorWithLegacy404,
  toApiError,
} from './trpcBase';

// On a 401 an anonymous caller retries once on a fresh interaction session; then one refresh through the shared promise and cross-tab lock, one retry.
const refreshOnUnauthorized: TRPCLink<AppRouter> =
  () =>
  ({ op, next }) =>
    observable((observer) => {
      let interactionRetried = false;
      let subscription: { unsubscribe: () => void };
      const refreshTokens = (error: TRPCClientError<AppRouter>) =>
        doRefresh().then(
          () => {
            subscription = next(op).subscribe(observer);
          },
          (refreshError: { silentAuthRedirect?: boolean }) => {
            if (!refreshError?.silentAuthRedirect) notifySessionInvalid();
            observer.error(error);
          },
        );
      const attempt = () => {
        subscription = next(op).subscribe({
          next: (value) => observer.next(value),
          complete: () => observer.complete(),
          error: (error) => {
            if (error.data?.code !== 'UNAUTHORIZED') {
              observer.error(error);
              return;
            }
            if (
              !interactionRetried &&
              typeof window !== 'undefined' &&
              !getAccessToken()
            ) {
              interactionRetried = true;
              refreshInteractionSession().then(() =>
                getStoredInteractionSessionKey()
                  ? attempt()
                  : refreshTokens(error),
              );
              return;
            }
            refreshTokens(error);
          },
        });
      };
      attempt();
      return () => subscription.unsubscribe();
    });

let pageUnloading = false;
let unloadListenersAttached = false;

const ensureUnloadListeners = () => {
  if (
    unloadListenersAttached ||
    typeof window === 'undefined' ||
    typeof window.addEventListener !== 'function'
  ) {
    return;
  }
  unloadListenersAttached = true;
  window.addEventListener('pagehide', () => {
    pageUnloading = true;
  });
  window.addEventListener('beforeunload', () => {
    pageUnloading = true;
  });
  window.addEventListener('pageshow', () => {
    pageUnloading = false;
  });
};

const errorCauseName = (
  error: TRPCClientError<AppRouter>,
): string | undefined => {
  const cause = error.cause as { name?: unknown } | undefined;
  return typeof cause?.name === 'string' ? cause.name : undefined;
};

// Every call of a batch that got no answer fails with the same cause object.
const reportedCauses = new WeakSet<Error>();

// No message: server error messages can echo the caller's input. trackEvent no-ops until PostHog initialises (browser only).
const reportFailure: TRPCLink<AppRouter> =
  () =>
  ({ op, next }) => {
    ensureUnloadListeners();
    return observable((observer) =>
      next(op).subscribe({
        next: (value) => observer.next(value),
        complete: () => observer.complete(),
        error: (error) => {
          observer.error(error);
          const causeName = error.data ? undefined : errorCauseName(error);
          if (
            !error.data &&
            (pageUnloading ||
              causeName === 'AbortError' ||
              (typeof navigator !== 'undefined' && navigator.onLine === false))
          ) {
            return;
          }
          if (!error.data && error.cause) {
            if (reportedCauses.has(error.cause)) return;
            reportedCauses.add(error.cause);
          }
          trackEvent('trpc_error', {
            path: op.path,
            type: op.type,
            code: error.data?.code,
            httpStatus: error.data?.httpStatus,
            ...(causeName && { causeName }),
          });
        },
      }),
    );
  };

const createClient = (readToken: () => string | undefined) =>
  createTRPCClient<AppRouter>({
    links: [
      // Outside the refresh link, so only the error the caller finally gets is reported.
      reportFailure,
      refreshOnUnauthorized,
      httpBatchLink({
        url: process.env.NEXT_PUBLIC_TRPC_URL ?? '',
        // A browser gets its interaction session first, then sends it beside the token.
        async headers() {
          await ensureInteractionSession();
          const token = readToken();
          const sessionKey = getStoredInteractionSessionKey();
          return {
            ...(token && { Authorization: `Bearer ${token}` }),
            ...(sessionKey && { 'X-Interaction-Session': sessionKey }),
          };
        },
      }),
    ],
  });

export const trpc: TRPCClient<AppRouter> = createClient(getAccessToken);

// A server render's own client, so a batch never carries another request's token.
export const trpcFor = (token?: string): TRPCClient<AppRouter> =>
  createClient(() => token);
