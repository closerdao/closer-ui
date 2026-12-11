'use client';

import dynamic from 'next/dynamic';
import Script from 'next/script';

import { useEffect } from 'react';

import { GoogleAnalytics } from 'nextjs-google-analytics';

import { REFERRAL_ID_LOCAL_STORAGE_KEY } from '../constants';
import type { PlatformConfig } from '../types/analytics';

const AcceptCookies = dynamic(() => import('../components/AcceptCookies'), {
  ssr: false,
});
const NewsletterPrompt = dynamic(() => import('./NewsletterPrompt'), {
  ssr: false,
});

/** Consent banner and analytics, all after the page has loaded: the Pages Router mounts the same ones from `_app`. */
export default function Deferred({
  posthogGeneral,
  facebookPixelId,
  appName,
}: {
  appName: string;
  posthogGeneral: PlatformConfig;
  facebookPixelId?: string;
}) {
  useEffect(() => {
    // Same capture as the Pages Router's _app; a visit without one keeps the stored referral.
    const referral = new URLSearchParams(window.location.search).get(
      'referral',
    );
    if (referral) localStorage.setItem(REFERRAL_ID_LOCAL_STORAGE_KEY, referral);
  }, []);

  useEffect(() => {
    const start = () =>
      import('../utils/posthog').then(({ initPostHog }) =>
        initPostHog(posthogGeneral),
      );
    if (typeof window.requestIdleCallback !== 'function') {
      const timer = setTimeout(start, 2000);
      return () => clearTimeout(timer);
    }
    const id = window.requestIdleCallback(start);
    return () => window.cancelIdleCallback(id);
  }, [posthogGeneral]);

  return (
    <>
      <AcceptCookies />
      <NewsletterPrompt appName={appName} />
      <GoogleAnalytics strategy="lazyOnload" />
      {facebookPixelId ? (
        <Script id="fb-pixel" strategy="lazyOnload">
          {`!function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}(window,document,'script','https://connect.facebook.net/en_US/fbevents.js');fbq('init',${JSON.stringify(facebookPixelId)});fbq('track','PageView');`}
        </Script>
      ) : null}
    </>
  );
}
