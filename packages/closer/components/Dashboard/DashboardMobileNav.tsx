import Link from 'next/link';
import { useRouter } from 'next/router';

import { useTranslations } from 'next-intl';

import { useAuth } from '../../contexts/auth';
import { useConfig } from '../../hooks/useConfig';
import useRBAC from '../../hooks/useRBAC';
import { isFeatureEnabled } from '../../utils/featureRegistry';
import { filterDashboardLinks, getDashboardLinks } from './dashboardLinks';

const DashboardMobileNav = () => {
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
    <nav className="xl:hidden fixed top-20 left-0 right-0 z-40 bg-white border-b border-gray-200 shadow-sm">
      <div className="overflow-x-auto">
        <div className="flex gap-2 px-4 py-2 min-w-max">
          {links.map((link) => {
            const isActive =
              path === link.url ||
              (link.url !== '/dashboard' && path.startsWith(link.url));
            return (
              <Link
                key={link.url}
                href={link.url}
                className={`px-3 py-1.5 text-sm whitespace-nowrap rounded-full transition-colors ${
                  isActive
                    ? 'bg-accent text-white'
                    : 'text-gray-600 hover:bg-gray-100'
                }`}
              >
                {link.label}
              </Link>
            );
          })}
        </div>
      </div>
    </nav>
  );
};

export default DashboardMobileNav;
