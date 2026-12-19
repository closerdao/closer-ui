import { FC, PropsWithChildren, useEffect, useRef } from 'react';

import { PostHogProvider as PostHogReactProvider } from 'posthog-js/react';

import { useConfig } from '../hooks/useConfig';
import {
  identifyUser,
  initPostHog,
  posthog,
  resetUser,
  setErrorReportPersonalTerms,
} from '../utils/posthog';
import { useAuth } from './auth';

export const PostHogProvider: FC<PropsWithChildren> = ({ children }) => {
  const { user, isLoading } = useAuth();
  const general = useConfig()?.general;
  const lastIdentified = useRef<string | null>(null);

  useEffect(() => {
    initPostHog(general);
  }, [general]);

  useEffect(() => {
    if (isLoading) return;
    const id = user?._id ? String(user._id) : null;
    const roles = user?.roles ?? [];
    const identity = id ? `${id}|${[...roles].sort().join(',')}` : null;
    if (identity && identity !== lastIdentified.current) {
      identifyUser(id as string, { roles });
      lastIdentified.current = identity;
    } else if (!identity) {
      resetUser();
      lastIdentified.current = null;
    }
  }, [isLoading, user?._id, user?.roles]);

  useEffect(() => {
    setErrorReportPersonalTerms([user?.screenname]);
  }, [user?.screenname]);

  return (
    <PostHogReactProvider client={posthog}>{children}</PostHogReactProvider>
  );
};
