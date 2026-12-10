import { event } from 'nextjs-google-analytics';

// category is the page or placement, e.g. Homepage, Footer.
export const trackEvent = (category: string | undefined, action: string) => {
  event(action, { category });
};
