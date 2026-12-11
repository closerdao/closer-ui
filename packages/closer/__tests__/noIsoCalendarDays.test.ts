import { readFileSync, readdirSync, statSync } from 'fs';
import path from 'path';

const ROOT = path.join(__dirname, '..');
const SCANNED = [
  'pages/stay',
  'utils/stays.api.ts',
  'utils/booking.helpers.ts',
  ...readdirSync(path.join(ROOT, 'utils'))
    .filter((name) => /^stay.*\.ts$/.test(name))
    .map((name) => `utils/${name}`),
];
const ISO_DAY_SLICE =
  /toISOString\(\)\s*\.\s*(slice\(\s*0\s*,\s*10\s*\)|substring\(\s*0\s*,\s*10\s*\)|split\(\s*['"]T['"]\s*\))/;

const sourceFiles = (rel: string): string[] => {
  const abs = path.join(ROOT, rel);
  if (!statSync(abs).isDirectory()) return [rel];
  return readdirSync(abs).flatMap((name) =>
    /\.(test|spec)\./.test(name) ? [] : sourceFiles(path.join(rel, name)),
  );
};

describe('stay calendar days', () => {
  it('are never cut from a UTC ISO string', () => {
    const offenders = SCANNED.flatMap(sourceFiles)
      .filter((file) => /\.(ts|tsx)$/.test(file))
      .flatMap((file) =>
        readFileSync(path.join(ROOT, file), 'utf8')
          .split('\n')
          .flatMap((line, i) =>
            ISO_DAY_SLICE.test(line) ? [`${file}:${i + 1}`] : [],
          ),
      );

    // Use convertToDateString for picker dates or getPropertyCalendarDay for stored instants.
    expect(offenders).toEqual([]);
  });
});
