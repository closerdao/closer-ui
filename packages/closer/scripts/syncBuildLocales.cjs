require('./ensureBuildLocalesExist.cjs');

const fs = require('fs');
const path = require('path');

const LOCALES_ROOT = path.join(__dirname, '..', 'locales');
const OUT_ROOT = path.join(__dirname, '..', 'generated', 'locales');

const APP_LOCALES = {
  lios: ['en', 'pl'],
  tdf: ['en', 'pt'],
  earthbound: ['en'],
  closer: ['en'],
  village: ['en', 'pt', 'pl'],
};

// A provisioned village builds with NEXT_PUBLIC_APP_NAME=<slug>; its optional overlay lives in locales/villages/<slug>/.
function overlayDir(app, appName) {
  if (app !== 'village') return path.join(LOCALES_ROOT, app);
  if (!appName || !/^[a-z0-9-]+$/.test(appName)) return null;
  return path.join(LOCALES_ROOT, 'villages', appName);
}

function readJson(filePath) {
  if (!fs.existsSync(filePath)) {
    return {};
  }
  const raw = fs.readFileSync(filePath, 'utf8');
  try {
    return JSON.parse(raw);
  } catch (e) {
    console.error(`[sync-build-locales] Invalid JSON: ${filePath}`);
    throw e;
  }
}

function mergeMessages(
  app,
  locale,
  appName = process.env.NEXT_PUBLIC_APP_NAME,
) {
  const base = readJson(path.join(LOCALES_ROOT, `base-${locale}.json`));
  const dir = overlayDir(app, appName);
  const overlay = dir ? readJson(path.join(dir, `${locale}.json`)) : {};
  // A village built in pt/pl shows English for untranslated keys, never a raw key path.
  const fallback =
    app === 'village' && locale !== 'en'
      ? {
          ...readJson(path.join(LOCALES_ROOT, 'base-en.json')),
          ...(dir ? readJson(path.join(dir, 'en.json')) : {}),
        }
      : {};
  return { ...fallback, ...base, ...overlay };
}

function main() {
  let written = 0;
  for (const [app, locales] of Object.entries(APP_LOCALES)) {
    const appDir = path.join(OUT_ROOT, app);
    fs.mkdirSync(appDir, { recursive: true });
    for (const locale of locales) {
      const merged = mergeMessages(app, locale);
      const outPath = path.join(appDir, `${locale}.json`);
      fs.writeFileSync(outPath, `${JSON.stringify(merged)}\n`, 'utf8');
      written += 1;
    }
  }
  console.log(`[sync-build-locales] wrote ${written} bundles to ${OUT_ROOT}`);
}

if (require.main === module) main();

module.exports = { mergeMessages };
