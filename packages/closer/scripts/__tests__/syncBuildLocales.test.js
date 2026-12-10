const fs = require('fs');
const path = require('path');

const { mergeMessages } = require('../syncBuildLocales.cjs');

const LOCALES = path.join(__dirname, '..', '..', 'locales');
const OVERLAY_DIR = path.join(LOCALES, 'villages', 'jest-test-village');
const base = JSON.parse(
  fs.readFileSync(path.join(LOCALES, 'base-en.json'), 'utf8'),
);
const someKey = Object.keys(base)[0];

describe('mergeMessages', () => {
  afterAll(() => fs.rmSync(OVERLAY_DIR, { recursive: true, force: true }));

  it('gives a village without an overlay the neutral base bundle', () => {
    expect(mergeMessages('village', 'en', 'no-such-village')).toEqual(base);
  });

  it('applies a village overlay from locales/villages/<slug>/', () => {
    fs.mkdirSync(OVERLAY_DIR, { recursive: true });
    fs.writeFileSync(
      path.join(OVERLAY_DIR, 'en.json'),
      JSON.stringify({ [someKey]: 'Village wording' }),
    );
    const merged = mergeMessages('village', 'en', 'jest-test-village');
    expect(merged[someKey]).toBe('Village wording');
    expect(Object.keys(merged)).toEqual(Object.keys(base));
  });

  it('ignores a slug that is not a plain path segment', () => {
    expect(mergeMessages('village', 'en', '../tdf')).toEqual(base);
  });

  it('keeps named apps on their own overlay regardless of the village slug', () => {
    const tdf = JSON.parse(
      fs.readFileSync(path.join(LOCALES, 'tdf', 'en.json'), 'utf8'),
    );
    expect(mergeMessages('tdf', 'en', 'anything')).toEqual({ ...base, ...tdf });
  });
});
