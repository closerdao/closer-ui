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
const PushNotificationModal = dynamic(
  () => import('closer/components/PushNotificationModal'),
  { ssr: false },
);
const TestSiteBanner = dynamic(
  () => import('closer/components/TestSiteBanner'),
  { ssr: false },
);

import LocaleMessagesNextIntlBridge from 'closer/components/LocaleMessagesNextIntlBridge';
import { FaviconLinks } from 'closer/components/Metatags/FaviconLinks';
import { ThemeStyles } from 'closer/components/Theming/ThemeStyles';
import TrackingScripts from 'closer/components/TrackingScripts';

import { blockchainConfig } from 'closer/config_blockchain';
import { REFERRAL_ID_LOCAL_STORAGE_KEY } from 'closer/constants';
import rbacDefaultConfig from 'closer/constants/rbac';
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
import { getAppConfigFromEnv } from 'closer/utils/appConfigFromEnv';

import configKeyed from '../configCached';
import '../styles/index.css';

const MyApp = ({ Component, pageProps }: AppProps) => {
  const router = useRouter();
  const { query } = router;
  const referral = query.referral;
  const [config] = useState<any>(() => {
    const mergedGeneral = mergeGeneralConfigWithDefaults(configKeyed.general);
    applyCurrencyLocaleFromGeneralConfig(mergedGeneral);
    return {
      ...prepareGeneralConfig(mergedGeneral),
      ...configKeyed,
      _configLoaded: true,
    };
  });
  const [rbacConfig] = useState<any>(
    () => configKeyed.rbac || rbacDefaultConfig,
  );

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
          ...getAppConfigFromEnv('tdf'),
          rbacConfig,
        }}
      >
        <ErrorBoundary>
          <LocaleMessagesNextIntlBridge
            timeZone={
              config?.TIME_ZONE ||
              process.env.NEXT_PUBLIC_DEFAULT_TIMEZONE ||
              getAppConfigFromEnv().DEFAULT_TIMEZONE
            }
            onError={(error) => {
              console.error('Error in NextIntlClientProvider', error);
            }}
          >
            <AuthProvider>
              <PostHogProvider>
                <PlatformProvider>
                  <WalletProvider>
                    <PushNotificationProvider>
                      <NewsletterProvider>
                        <Layout>
                          <TrackingScripts
                            facebookPixelId={FACEBOOK_PIXEL_ID}
                            trackPageViews
                          />
                          <PushNotificationModal />
                          <Component {...pageProps} config={config} />
                        </Layout>
                      </NewsletterProvider>
                      <AcceptCookies />
                      <TestSiteBanner />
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
