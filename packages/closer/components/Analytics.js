import { event } from 'nextjs-google-analytics';

/**
 * arg category String [Page] I.e. Homepage, MemberProfile, Footer
 * arg action
 */
export const trackEvent = (category, action) => {
  if (window.logLevel > 1) {
    console.log(category, action);
  }

  event({ category, label: action });
};
