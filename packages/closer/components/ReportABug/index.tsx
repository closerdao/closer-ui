import Link from 'next/link';

import { useTranslations } from 'next-intl';

const ReportABug = () => {
  const t = useTranslations();
  return (
    <p className="text-center mt-4">
      🐛{' '}
      <Link
        className=""
        href="https://docs.google.com/forms/d/e/1FAIpQLScUXFAVK1k3LCQuRQGRnuTHrs1TPDOAHTN7pFVm7kLuZbRnNQ/viewform?usp=dialog"
        target="_blank"
      >
        {t('report_a_bug')}
      </Link>
    </p>
  );
};

export default ReportABug;
