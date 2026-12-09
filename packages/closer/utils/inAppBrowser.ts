const IN_APP_BROWSER_PATTERNS = [
  /Instagram/,
  /FBAN|FBAV|FB_IAB|FB4A/,
  /LinkedInApp/,
  /musical_ly|BytedanceWebview|TikTok/,
  /\bLine\/\d/,
  /Barcelona|Snapchat|Pinterest|MicroMessenger/,
  /; wv\)/,
];

export const isInAppBrowser = (userAgent: string): boolean =>
  IN_APP_BROWSER_PATTERNS.some((pattern) => pattern.test(userAgent));
