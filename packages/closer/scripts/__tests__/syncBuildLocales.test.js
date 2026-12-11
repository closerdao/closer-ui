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

  it('fills a non-English village bundle with English for untranslated keys', () => {
    const pl = JSON.parse(
      fs.readFileSync(path.join(LOCALES, 'base-pl.json'), 'utf8'),
    );
    const untranslated = Object.keys(base).find((key) => !(key in pl));
    const translated = Object.keys(pl)[0];
    const merged = mergeMessages('village', 'pl', 'no-such-village');
    expect(merged[untranslated]).toBe(base[untranslated]);
    expect(merged[translated]).toBe(pl[translated]);
  });

  it("keeps a village's English overlay under its pt bundle", () => {
    fs.mkdirSync(OVERLAY_DIR, { recursive: true });
    const untranslated = Object.keys(base).find(
      (key) =>
        !(
          key in
          JSON.parse(
            fs.readFileSync(path.join(LOCALES, 'base-pt.json'), 'utf8'),
          )
        ),
    );
    fs.writeFileSync(
      path.join(OVERLAY_DIR, 'en.json'),
      JSON.stringify({ [untranslated]: 'Village wording' }),
    );
    expect(
      mergeMessages('village', 'pt', 'jest-test-village')[untranslated],
    ).toBe('Village wording');
  });

  it('keeps named apps on their own overlay regardless of the village slug', () => {
    const tdf = JSON.parse(
      fs.readFileSync(path.join(LOCALES, 'tdf', 'en.json'), 'utf8'),
    );
    expect(mergeMessages('tdf', 'en', 'anything')).toEqual({ ...base, ...tdf });
  });
});
