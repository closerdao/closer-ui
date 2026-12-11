const path = require('path');

const { villageLanguage } = require(
  path.join(
    __dirname,
    '..',
    '..',
    '..',
    '..',
    'apps',
    'village-app',
    'languages.cjs',
  ),
);

describe('villageLanguage', () => {
  it('defaults to English when unset', () => {
    expect(villageLanguage(undefined)).toBe('en');
    expect(villageLanguage('')).toBe('en');
  });

  it.each(['en', 'pt', 'pl'])('accepts %s', (language) => {
    expect(villageLanguage(language)).toBe(language);
  });

  it('fails the build on an unsupported language', () => {
    expect(() => villageLanguage('de')).toThrow(/NEXT_PUBLIC_DEFAULT_LANGUAGE/);
  });
});
