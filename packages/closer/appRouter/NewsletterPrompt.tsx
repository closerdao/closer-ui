'use client';

import { RouterContext } from 'next/dist/shared/lib/router-context.shared-runtime';
import type { NextRouter } from 'next/router';

import { useEffect, useMemo, useState } from 'react';

import PromptFixedBottom from '../components/PromptFixedBottom';

import { AuthContext } from '../contexts/auth';
import { ConfigContext } from '../contexts/config';
import { NewsletterProvider } from '../contexts/newsletter';
import { getAccessToken, getRefreshToken } from '../utils/authStorage';
import { SIGNED_OUT_EVENT } from './sessionEvents';

/** The Pages Router's floating newsletter prompt, given the few context values it reads, so it runs unchanged here. */
export default function NewsletterPrompt({ appName }: { appName: string }) {
  // A stored session counts as signed in, as in SessionMenu: members never see the prompt.
  const [isAuthenticated, setIsAuthenticated] = useState(() =>
    Boolean(getAccessToken() || getRefreshToken()),
  );
  useEffect(() => {
    const signedOut = () => setIsAuthenticated(false);
    window.addEventListener(SIGNED_OUT_EVENT, signedOut);
    return () => window.removeEventListener(SIGNED_OUT_EVENT, signedOut);
  }, []);
  const value = useMemo(() => {
    const path = window.location.pathname;
    return {
      router: { pathname: path, asPath: path } as NextRouter,
      auth: { isAuthenticated, isLoading: false } as never,
    };
  }, [isAuthenticated]);
  return (
    <RouterContext.Provider value={value.router}>
      <ConfigContext.Provider value={{ APP_NAME: appName }}>
        <AuthContext.Provider value={value.auth}>
          <NewsletterProvider>
            <PromptFixedBottom />
          </NewsletterProvider>
        </AuthContext.Provider>
      </ConfigContext.Provider>
    </RouterContext.Provider>
  );
}
