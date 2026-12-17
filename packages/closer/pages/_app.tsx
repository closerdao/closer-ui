import { AppProps } from 'next/app';
import Head from 'next/head';
import { useRouter } from 'next/router';

import { useEffect, useState } from 'react';
import 'react-image-lightbox/style.css';

import { ErrorBoundary } from '../components/ErrorBoundary';
import LocaleMessagesNextIntlBridge from '../components/LocaleMessagesNextIntlBridge';
import { PromptGetInTouchProvider } from '../components/PromptGetInTouchContext';
import PushNotificationModal from '../components/PushNotificationModal';
import TrackingScripts from '../components/TrackingScripts';

import configKeyed from '../configCached';
import { blockchainConfig } from '../config_blockchain';
import { REFERRAL_ID_LOCAL_STORAGE_KEY } from '../constants';
import { AuthProvider } from '../contexts/auth';
import { ConfigProvider } from '../contexts/config';
import { NewsletterProvider } from '../contexts/newsletter';
import { PlatformProvider } from '../contexts/platform';
import { PushNotificationProvider } from '../contexts/push-notifications';
import { WalletProvider } from '../contexts/wallet';
import { useNavigationMetrics } from '../hooks/useNavigationMetrics';
import {
  applyCurrencyLocaleFromGeneralConfig,
  mergeGeneralConfigWithDefaults,
  prepareGeneralConfig,
} from '../utils/app.helpers';
import { linkedMetricFields, logMetric } from '../utils/metrics';

const buildStateFromKeyedConfig = (
  keyedConfig: Record<string, any>,
  configLoaded: boolean,
) => {
  const mergedGeneral = mergeGeneralConfigWithDefaults({
    ...keyedConfig.general,
    rbacConfig: keyedConfig.rbac || {},
  });
  applyCurrencyLocaleFromGeneralConfig(mergedGeneral);
  return {
    ...prepareGeneralConfig(mergedGeneral),
    ...keyedConfig,
    _configLoaded: configLoaded,
  };
};

const MyApp = ({ Component, pageProps }: AppProps) => {
  const router = useRouter();
  const { query } = router;
  const referral = query.referral;

  const [config] = useState<any>(() =>
    buildStateFromKeyedConfig(configKeyed, true),
  );

  const { FACEBOOK_PIXEL_ID } = config || {};

  useNavigationMetrics();

  useEffect(() => {
    if (referral) {
      localStorage.setItem(REFERRAL_ID_LOCAL_STORAGE_KEY, referral as string);

      void logMetric({
        event: 'referral-view',
        category: 'affiliate',
        value: String(referral),
        ...linkedMetricFields(
          'Affiliate',
          typeof referral === 'string' ? referral : undefined,
        ),
      });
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

      <ConfigProvider
        config={{
          ...config,
          ...blockchainConfig,
        }}
      >
        <LocaleMessagesNextIntlBridge
          timeZone={config.timeZone || 'Europe/Lisbon'}
        >
          <AuthProvider>
            <PlatformProvider>
              <WalletProvider>
                <PushNotificationProvider>
                  <TrackingScripts
                    facebookPixelId={FACEBOOK_PIXEL_ID}
                    trackPageViews
                  />
                  <PromptGetInTouchProvider>
                    <NewsletterProvider>
                      <PushNotificationModal />
                      <ErrorBoundary>
                        <Component {...pageProps} config={config} />
                      </ErrorBoundary>
                    </NewsletterProvider>
                  </PromptGetInTouchProvider>
                </PushNotificationProvider>
              </WalletProvider>
            </PlatformProvider>
          </AuthProvider>
        </LocaleMessagesNextIntlBridge>
      </ConfigProvider>
    </>
  );
};

export default MyApp;
