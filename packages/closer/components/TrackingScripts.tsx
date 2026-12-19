'use client';

import Script, { type ScriptProps } from 'next/script';

import { GoogleAnalytics } from 'nextjs-google-analytics';

import { useCookieConsent } from '../hooks/useCookieConsent';

type Props = {
  facebookPixelId?: string;
  trackPageViews?: boolean;
  gaStrategy?: ScriptProps['strategy'];
};

/** Analytics and marketing scripts, mounted only once the visitor has accepted all cookies. */
const TrackingScripts = ({
  facebookPixelId,
  trackPageViews,
  gaStrategy,
}: Props) => {
  const consent = useCookieConsent();
  if (consent !== 'all') return null;

  return (
    <>
      <GoogleAnalytics trackPageViews={trackPageViews} strategy={gaStrategy} />
      {facebookPixelId ? (
        <Script id="fb-pixel" strategy="lazyOnload">
          {`!function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}(window,document,'script','https://connect.facebook.net/en_US/fbevents.js');fbq('init',${JSON.stringify(facebookPixelId)});fbq('track','PageView');`}
        </Script>
      ) : null}
    </>
  );
};

export default TrackingScripts;
