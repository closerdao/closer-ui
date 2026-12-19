import { AppProps } from 'next/app';
import dynamic from 'next/dynamic';
import Head from 'next/head';
import { useRouter } from 'next/router';

import { useEffect, useState } from 'react';

import { ErrorBoundary } from '@/components/ErrorBoundary';
import { Layout } from '@/components/Layout';

const AcceptCookies = dynamic(() => import('closer/components/AcceptCookies'), {
  ssr: false,
});

import LocaleMessagesNextIntlBridge from 'closer/components/LocaleMessagesNextIntlBridge';
import { FaviconLinks } from 'closer/components/Metatags/FaviconLinks';
import { ThemeStyles } from 'closer/components/Theming/ThemeStyles';
import TrackingScripts from 'closer/components/TrackingScripts';

import configKeyed from 'closer/configCached';
import { blockchainConfig } from 'closer/config_blockchain';
import { REFERRAL_ID_LOCAL_STORAGE_KEY } from 'closer/constants';
import { AuthProvider } from 'closer/contexts/auth';
import { ConfigProvider } from 'closer/contexts/config';
import { NewsletterProvider } from 'closer/contexts/newsletter';
import { PlatformProvider } from 'closer/contexts/platform';
import { PostHogProvider } from 'closer/contexts/posthog';
import { PushNotificationProvider } from 'closer/contexts/push-notifications';
import { WalletProvider } from 'closer/contexts/wallet';
import { useNavigationMetrics } from 'closer/hooks/useNavigationMetrics';
import {
  applyCurrencyLocaleFromGeneralConfig,
  mergeGeneralConfigWithDefaults,
  prepareGeneralConfig,
} from 'closer/utils/app.helpers';

import { villageConfigDefaults } from '../config';
import { appConfigFromEnv, env } from '../env';
import '../styles/index.css';

const MyApp = ({ Component, pageProps }: AppProps) => {
  const router = useRouter();
  const { query } = router;
  const referral = query.referral;

  const [config] = useState<any>(() => {
    // mergeGeneralConfigWithDefaults layers the *shared* config defaults under
    // the fetched config, and the shared default for platformName is TDF's own
    // name. A village that has not set one must not inherit it — fall back to
    // the single neutral default in ../config instead.
    const mergedGeneral = mergeGeneralConfigWithDefaults({
      ...configKeyed.general,
      platformName:
        configKeyed.general?.platformName ||
        villageConfigDefaults.general.platformName,
    });
    applyCurrencyLocaleFromGeneralConfig(mergedGeneral);
    return {
      ...prepareGeneralConfig(mergedGeneral),
      ...configKeyed,
      _configLoaded: true,
    };
  });

  const { FACEBOOK_PIXEL_ID } = config || {};

  useNavigationMetrics();

  useEffect(() => {
    if (referral) {
      localStorage.setItem(REFERRAL_ID_LOCAL_STORAGE_KEY, referral as string);
    }
  }, [referral]);

  return (
    <>
      <Head>
        <link rel="preconnect" href="https://challenges.cloudflare.com" />
        <meta
          name="viewport"
          content="width=device-width, initial-scale=1.0, maximum-scale=1.0"
        />
      </Head>

      <FaviconLinks favicon={config?.FAVICON} />

      <ThemeStyles theming={config?.theming} />

      <ConfigProvider
        config={{
          ...config,
          ...blockchainConfig,
          ...appConfigFromEnv,
        }}
      >
        <ErrorBoundary>
          <LocaleMessagesNextIntlBridge
            timeZone={
              config?.TIME_ZONE ||
              env.NEXT_PUBLIC_DEFAULT_TIMEZONE ||
              appConfigFromEnv.DEFAULT_TIMEZONE
            }
          >
            <AuthProvider>
              <PostHogProvider>
                <PlatformProvider>
                  <WalletProvider>
                    <PushNotificationProvider>
                      <Layout>
                        <TrackingScripts
                          facebookPixelId={FACEBOOK_PIXEL_ID}
                          trackPageViews
                        />
                        <NewsletterProvider>
                          <Component {...pageProps} config={config} />
                        </NewsletterProvider>
                      </Layout>
                      <AcceptCookies />
                    </PushNotificationProvider>
                  </WalletProvider>
                </PlatformProvider>
              </PostHogProvider>
            </AuthProvider>
          </LocaleMessagesNextIntlBridge>
        </ErrorBoundary>
      </ConfigProvider>
    </>
  );
};

export default MyApp;
