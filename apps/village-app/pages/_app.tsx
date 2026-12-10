import { AppProps } from 'next/app';
import dynamic from 'next/dynamic';
import Head from 'next/head';
import { useRouter } from 'next/router';
import Script from 'next/script';

import { useEffect, useState } from 'react';

import { ErrorBoundary } from '@/components/ErrorBoundary';
import { Layout } from '@/components/Layout';

const AcceptCookies = dynamic(() => import('closer/components/AcceptCookies'), {
  ssr: false,
});

import LocaleMessagesNextIntlBridge from 'closer/components/LocaleMessagesNextIntlBridge';
import { FaviconLinks } from 'closer/components/Metatags/FaviconLinks';
import { ThemeStyles } from 'closer/components/Theming/ThemeStyles';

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
import { GoogleAnalytics } from 'nextjs-google-analytics';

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

      {FACEBOOK_PIXEL_ID && (
        <Script
          id="fb-pixel"
          strategy="afterInteractive"
          dangerouslySetInnerHTML={{
            __html: `
  !function(f,b,e,v,n,t,s)
  {if(f.fbq)return;n=f.fbq=function(){n.callMethod?
  n.callMethod.apply(n,arguments):n.queue.push(arguments)};
  if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';
  n.queue=[];t=b.createElement(e);t.async=!0;
  t.src=v;s=b.getElementsByTagName(e)[0];
  s.parentNode.insertBefore(t,s)}(window, document,'script',
  'https://connect.facebook.net/en_US/fbevents.js');
  fbq('init', '${FACEBOOK_PIXEL_ID}');
  fbq('track', 'PageView');
  `,
          }}
        />
      )}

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
                        <GoogleAnalytics trackPageViews />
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
