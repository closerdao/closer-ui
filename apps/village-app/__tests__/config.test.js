import { humanizeVillageSlug, villageConfigDefaults } from '../config';

describe('humanizeVillageSlug', () => {
  it('turns a provisioning slug into a display name', () => {
    expect(humanizeVillageSlug('sunset-valley')).toBe('Sunset Valley');
  });

  it('handles underscores and extra whitespace', () => {
    expect(humanizeVillageSlug('  green_hill_commons ')).toBe(
      'Green Hill Commons',
    );
  });

  it('handles a single-word slug', () => {
    expect(humanizeVillageSlug('demo')).toBe('Demo');
  });

  it('returns an empty string for empty input', () => {
    expect(humanizeVillageSlug('')).toBe('');
    expect(humanizeVillageSlug(undefined)).toBe('');
    expect(humanizeVillageSlug(null)).toBe('');
  });
});

describe('villageConfigDefaults', () => {
  it('fills every general default when general is missing', () => {
    expect(villageConfigDefaults.general).toMatchObject({
      appName: 'closer',
      timeZone: 'Europe/Lisbon',
      primaryCtaVisitor: 'login',
    });
  });

  it('names the village from the provisioning slug', () => {
    const previous = process.env.NEXT_PUBLIC_APP_NAME;
    process.env.NEXT_PUBLIC_APP_NAME = 'sunset-valley';
    jest.isolateModules(() => {
      expect(
        require('../config').villageConfigDefaults.general.platformName,
      ).toBe('Sunset Valley');
    });
    if (previous === undefined) delete process.env.NEXT_PUBLIC_APP_NAME;
    else process.env.NEXT_PUBLIC_APP_NAME = previous;
  });

  it('leaves the name empty rather than inventing placeholder copy', () => {
    const previous = process.env.NEXT_PUBLIC_APP_NAME;
    delete process.env.NEXT_PUBLIC_APP_NAME;
    jest.isolateModules(() => {
      expect(
        require('../config').villageConfigDefaults.general.platformName,
      ).toBe('');
    });
    if (previous === undefined) delete process.env.NEXT_PUBLIC_APP_NAME;
    else process.env.NEXT_PUBLIC_APP_NAME = previous;
  });
});
