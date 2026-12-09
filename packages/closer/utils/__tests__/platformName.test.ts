import { formatPageTitle, resolvePlatformName } from '../platformName';

describe('resolvePlatformName', () => {
  it('prefers the live general config', () => {
    expect(
      resolvePlatformName(
        { platformName: 'Moos' },
        { PLATFORM_NAME: 'Closer' },
      ),
    ).toBe('Moos');
  });

  it('falls back to the app config', () => {
    expect(
      resolvePlatformName({ platformName: '' }, { PLATFORM_NAME: 'Closer' }),
    ).toBe('Closer');
  });

  it('is empty, never "undefined", when neither has a name', () => {
    expect(resolvePlatformName(null, undefined)).toBe('');
    expect(resolvePlatformName({}, {})).toBe('');
  });

  it('trims whitespace-only names to empty', () => {
    expect(resolvePlatformName({ platformName: '  ' }, null)).toBe('');
  });
});

describe('formatPageTitle', () => {
  it('joins parts with a dash', () => {
    expect(formatPageTitle('Blog', 'Moos')).toBe('Blog - Moos');
  });

  it('drops empty parts without a dangling separator', () => {
    expect(formatPageTitle('Blog', '')).toBe('Blog');
    expect(formatPageTitle('', 'Blog', undefined, null)).toBe('Blog');
    expect(formatPageTitle('')).toBe('');
  });
});
