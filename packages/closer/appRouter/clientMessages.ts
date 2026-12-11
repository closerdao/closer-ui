// What the client components on this page translate; block content adds its own `_i18n_` keys.
const CLIENT_MESSAGE_KEYS = [
  'custom_pages_image_not_found',
  'cookie_consent_text',
  'cookie_consent_text_link',
  'cookie_consent_button',
  'navigation_sign_in',
  'navigation_sign_in_cta',
  'navigation_signup',
  'navigation_sign_out',
  'navigation_dashboard',
  'menu_group_settings',
  'newsletter_email_placeholder',
  'newsletter_signup',
  'newsletter_success',
  'newsletter_title',
  'stay_in_touch',
];

// The full catalog is hundreds of KB; the browser gets only the strings it renders.
export const clientMessages = (
  messages: Record<string, unknown>,
  sections: unknown,
): Record<string, unknown> => {
  const blockKeys = Array.from(
    JSON.stringify(sections ?? []).matchAll(/_i18n_([A-Za-z0-9_]+)/g),
    (match) => match[1],
  );
  return Object.fromEntries(
    [...CLIENT_MESSAGE_KEYS, ...blockKeys]
      .filter((key) => key in messages)
      .map((key) => [key, messages[key]]),
  );
};
