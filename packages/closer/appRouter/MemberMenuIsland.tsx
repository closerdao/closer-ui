'use client';

import { RouterContext } from 'next/dist/shared/lib/router-context.shared-runtime';
import type { NextRouter } from 'next/router';

import { useState } from 'react';

import LocaleMessagesNextIntlBridge from '../components/LocaleMessagesNextIntlBridge';
import MemberMenu from '../components/MemberMenu';

import configKeyed from '../configCached';
import { blockchainConfig } from '../config_blockchain';
import rbacDefaultConfig from '../constants/rbac';
import { AuthProvider, useAuth } from '../contexts/auth';
import { ConfigProvider } from '../contexts/config';
import { PlatformProvider } from '../contexts/platform';
import { WalletProvider } from '../contexts/wallet';
import {
  applyCurrencyLocaleFromGeneralConfig,
  mergeGeneralConfigWithDefaults,
  prepareGeneralConfig,
} from '../utils/app.helpers';
import { getAppConfigFromEnv } from '../utils/appConfigFromEnv';
import { deriveMemberMenuFeatureFlags } from '../utils/memberMenuFeatureFlags';
import { localizeHref } from './localizeHref';

const buildConfig = (): Record<string, any> => {
  const general = mergeGeneralConfigWithDefaults(configKeyed.general);
  applyCurrencyLocaleFromGeneralConfig(general);
  return {
    ...prepareGeneralConfig(general),
    ...configKeyed,
    _configLoaded: true,
    ...blockchainConfig,
    ...getAppConfigFromEnv(),
    rbacConfig: configKeyed.rbac || rbacDefaultConfig,
  };
};

// The menu's profile block sends a visitor to sign in, so it waits for this provider to load the member.
const LoadedMemberMenu = ({ config }: { config: Record<string, any> }) =>
  useAuth().user ? (
    <MemberMenu {...deriveMemberMenuFeatureFlags(config)} />
  ) : null;

/** The Pages Router's member menu, given the providers `_app` gives it; loaded only once a member opens the menu. */
export default function MemberMenuIsland({
  locale,
  isOpen,
}: {
  locale: string;
  isOpen: boolean;
}) {
  const [config] = useState(buildConfig);
  const [router] = useState(() => {
    const path = window.location.pathname;
    // Only a non-default locale is served under its own prefix, and Pages Router links here lose it on click.
    const localize = (url: string) =>
      path.startsWith(`/${locale}`) ? (localizeHref(url, locale) ?? url) : url;
    // Every other route is a Pages Router one, so leaving this page is a document load.
    return {
      pathname: path,
      asPath: path,
      query: {},
      locale,
      prefetch: async () => {},
      push: async (url: string) => {
        window.location.assign(localize(url));
        return true;
      },
      replace: async (url: string) => {
        window.location.replace(localize(url));
        return true;
      },
    } as unknown as NextRouter;
  });

  return (
    <RouterContext.Provider value={router}>
      <ConfigProvider config={config}>
        <LocaleMessagesNextIntlBridge
          timeZone={config.TIME_ZONE || config.DEFAULT_TIMEZONE}
        >
          <AuthProvider>
            <PlatformProvider>
              <WalletProvider>
                {isOpen ? <LoadedMemberMenu config={config} /> : null}
              </WalletProvider>
            </PlatformProvider>
          </AuthProvider>
        </LocaleMessagesNextIntlBridge>
      </ConfigProvider>
    </RouterContext.Provider>
  );
}
