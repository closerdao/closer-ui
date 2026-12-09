interface PlatformNameSource {
  platformName?: unknown;
}

interface DefaultPlatformNameSource {
  PLATFORM_NAME?: unknown;
}

/** The village's display name: live `general` config first, then the build-time app config, else ''. */
export const resolvePlatformName = (
  generalConfig?: PlatformNameSource | null,
  defaultConfig?: DefaultPlatformNameSource | null,
): string =>
  String(
    generalConfig?.platformName || defaultConfig?.PLATFORM_NAME || '',
  ).trim();

/** Joins title parts with ' - ', dropping empty ones so a blank name leaves no dangling separator. */
export const formatPageTitle = (
  ...parts: (string | null | undefined)[]
): string =>
  parts
    .map((part) => (part ?? '').trim())
    .filter(Boolean)
    .join(' - ');
