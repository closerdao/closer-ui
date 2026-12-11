const VILLAGE_LANGUAGES = ['en', 'pt', 'pl'];

function villageLanguage(value) {
  if (!value) return 'en';
  if (!VILLAGE_LANGUAGES.includes(value)) {
    throw new Error(
      `NEXT_PUBLIC_DEFAULT_LANGUAGE must be one of ${VILLAGE_LANGUAGES.join(', ')}; got "${value}"`,
    );
  }
  return value;
}

module.exports = { VILLAGE_LANGUAGES, villageLanguage };
