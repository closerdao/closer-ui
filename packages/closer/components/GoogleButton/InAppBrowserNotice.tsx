import { useState } from 'react';

import { Check, Copy } from 'lucide-react';
import { useTranslations } from 'next-intl';

const InAppBrowserNotice = () => {
  const t = useTranslations();
  const [copied, setCopied] = useState(false);
  const canCopy = Boolean(navigator.clipboard);

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div
      data-testid="in-app-browser-notice"
      className="rounded-md border border-gray-200 bg-gray-50 p-3 text-sm text-gray-700 flex flex-col gap-2"
    >
      <p>{t('google_in_app_browser_notice')}</p>
      {canCopy && (
        <button
          type="button"
          onClick={copyLink}
          className="self-start inline-flex items-center gap-1 font-medium text-accent underline hover:no-underline"
        >
          {copied ? <Check size={14} /> : <Copy size={14} />}
          {copied
            ? t('google_in_app_browser_link_copied')
            : t('google_in_app_browser_copy_link')}
        </button>
      )}
    </div>
  );
};

export default InAppBrowserNotice;
