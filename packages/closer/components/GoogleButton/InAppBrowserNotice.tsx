import { useState } from 'react';

import { Check, Copy } from 'lucide-react';
import { useTranslations } from 'next-intl';

const InAppBrowserNotice = () => {
  const t = useTranslations();
  const [copied, setCopied] = useState(false);
  const [showLink, setShowLink] = useState(!navigator.clipboard);

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
    } catch {
      setShowLink(true);
    }
  };

  return (
    <div
      data-testid="in-app-browser-notice"
      className="rounded-md border border-gray-200 bg-gray-50 p-3 text-sm text-gray-700 flex flex-col gap-2"
    >
      <p>{t('google_in_app_browser_notice')}</p>
      {showLink ? (
        <input
          readOnly
          aria-label={t('google_in_app_browser_copy_link')}
          value={window.location.href}
          onFocus={(event) => event.target.select()}
          className="w-full rounded border border-gray-300 bg-white px-2 py-1 text-xs"
        />
      ) : (
        <button
          type="button"
          onClick={copyLink}
          className="self-start inline-flex items-center gap-1 font-medium text-accent underline hover:no-underline"
        >
          {copied ? <Check size={14} /> : <Copy size={14} />}
          <span role="status">
            {copied
              ? t('google_in_app_browser_link_copied')
              : t('google_in_app_browser_copy_link')}
          </span>
        </button>
      )}
    </div>
  );
};

export default InAppBrowserNotice;
