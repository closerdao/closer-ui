import { isTdfApp } from '../../hooks/useConfig';
import { isFeatureEnabled } from '../../utils/featureRegistry';

export interface PageEditorFeatureFlags {
  fundraiser: boolean;
  token: boolean;
  webinar: boolean;
  events: boolean;
  booking: boolean;
  citizenship: boolean;
  cohousing: boolean;
  volunteering: boolean;
  subscriptions: boolean;
  team: boolean;
  press: boolean;
  dataroom: boolean;
}

interface AppConfigShape {
  APP_NAME?: string;
  fundraiser?: { enabled?: boolean };
  webinar?: { enabled?: boolean };
  events?: { enabled?: boolean };
  booking?: { enabled?: boolean };
  citizenship?: { enabled?: boolean };
  cohousing?: { enabled?: boolean };
  volunteering?: { enabled?: boolean };
  subscriptions?: { enabled?: boolean };
}

export const getPageEditorFeatureFlags = (
  config: AppConfigShape | null | undefined,
): PageEditorFeatureFlags => ({
  fundraiser: isFeatureEnabled('fundraiser', config),
  token: isFeatureEnabled('tokenSale', config),
  webinar: isFeatureEnabled('webinar', config),
  events: isFeatureEnabled('events', config),
  booking: isFeatureEnabled('booking', config),
  citizenship: isFeatureEnabled('citizenship', config),
  cohousing: isFeatureEnabled('cohousing', config),
  volunteering: isFeatureEnabled('volunteering', config),
  subscriptions: isFeatureEnabled('subscriptions', config),
  team: true,
  press: true,
  dataroom: isTdfApp(config),
});
