import Link from 'next/link';
import { useRouter } from 'next/router';

import { useTranslations } from 'next-intl';

import { useAuth } from '../../contexts/auth';
import { useConfig } from '../../hooks/useConfig';
import useRBAC from '../../hooks/useRBAC';
import { isFeatureEnabled } from '../../utils/featureRegistry';
import { filterDashboardLinks, getDashboardLinks } from './dashboardLinks';

const DashboardNav = () => {
  const t = useTranslations();
  const router = useRouter();
  const path = router.pathname;
  const config = useConfig();
  const { user } = useAuth();
  const { hasAccess } = useRBAC();

  const isBookingEnabled = isFeatureEnabled('booking', config);
  const isLearningHubEnabled = isFeatureEnabled('learningHub', config);
  const isAffiliateEnabled = isFeatureEnabled('affiliate', config);
  const isTokenEnabled = isFeatureEnabled('web3Wallet', config);
  const isApplicationsEnabled = isFeatureEnabled('applications', config);
  const isCitizenshipEnabled = isFeatureEnabled('citizenship', config);
  const isCohousingEnabled = isFeatureEnabled('cohousing', config);
  const isEngagementEnabled = isFeatureEnabled('engagement', config);

  const links = filterDashboardLinks(
    getDashboardLinks(t, {
      isBookingEnabled,
      isLearningHubEnabled,
      isAffiliateEnabled,
      isTokenEnabled,
      isApplicationsEnabled,
      isCitizenshipEnabled,
      isCohousingEnabled,
      isEngagementEnabled,
    }),
    user?.roles || [],
    hasAccess,
  );

  if (links.length === 0) {
    return null;
  }

  return (
    <nav className="hidden xl:block w-0 xl:w-[200px] flex-shrink-0 px-3 pt-6">
      <div className="flex flex-col gap-1">
        {links.map((link) => {
          const isActive =
            path === link.url ||
            (link.url !== '/dashboard' && path.startsWith(link.url));
          return (
            <Link
              key={link.url}
              href={link.url}
              className={`px-3 py-2 text-sm rounded-md transition-colors ${
                isActive
                  ? 'bg-accent-light font-medium'
                  : 'text-gray-600 hover:bg-gray-100'
              }`}
            >
              {link.label}
            </Link>
          );
        })}
      </div>
    </nav>
  );
};

export default DashboardNav;
