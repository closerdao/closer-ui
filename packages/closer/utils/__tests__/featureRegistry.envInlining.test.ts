// Next inlines only literal `process.env.NEXT_PUBLIC_…` reads, and Jest cannot tell, so these source checks guard it.
import { readFileSync, readdirSync, statSync } from 'fs';
import { join, relative } from 'path';

import { FEATURE_REGISTRY } from '../featureRegistry';

const stripComments = (source: string) =>
  source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');

const REPO_ROOT = join(__dirname, '..', '..', '..', '..');
const registryCode = stripComments(
  readFileSync(join(__dirname, '..', 'featureRegistry.ts'), 'utf8'),
);

// Read literally on purpose: they pick a dynamic import, or seed a schema default.
const LITERAL_READ_ALLOWLIST = [
  'packages/closer/utils/featureRegistry.ts',
  'packages/closer/contexts/wallet/index.tsx',
  'packages/closer/pages/members/[slug].tsx',
  'packages/closer/config.ts',
];

const SKIPPED_DIRS = new Set([
  'node_modules',
  '.next',
  '.turbo',
  'generated',
  'abis',
  'public',
  'coverage',
  '__tests__',
  'test',
]);

const listSources = (dir: string): string[] =>
  readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) {
      return SKIPPED_DIRS.has(name) ? [] : listSources(path);
    }
    if (!/\.(ts|tsx|js)$/.test(name) || /\.test\./.test(name)) return [];
    if (name === 'env.js') return [];
    return [path];
  });

describe('featureRegistry — env reads survive bundling', () => {
  it('never reads process.env with a computed key', () => {
    expect(registryCode).not.toMatch(/process\.env\s*\[/);
  });

  it.each(
    Object.entries(FEATURE_REGISTRY).flatMap(([feature, entry]) =>
      'envVar' in entry ? [[feature, entry.envVar] as const] : [],
    ),
  )('%s gates on a literal process.env.%s', (_feature, envVar) => {
    expect(registryCode).toMatch(
      new RegExp(`envGate: \\(\\) => process\\.env\\.${envVar},`),
    );
  });

  it('is the only source that reads a feature flag', () => {
    const offenders = ['packages/closer', 'apps']
      .flatMap((dir) => listSources(join(REPO_ROOT, dir)))
      .filter((path) =>
        /process\.env\.NEXT_PUBLIC_FEATURE_/.test(
          stripComments(readFileSync(path, 'utf8')),
        ),
      )
      .map((path) => relative(REPO_ROOT, path))
      .filter((path) => !LITERAL_READ_ALLOWLIST.includes(path));

    expect(offenders).toEqual([]);
  });

  // The env half alone is only for screens that edit the config switch itself.
  it.each([
    [
      'isFeatureUnlockedByEnv',
      [
        'packages/closer/constants/featureFlags.ts',
        'packages/closer/utils/featureRegistry.ts',
      ],
    ],
    [
      'isConfigUnlockedByEnv',
      [
        'packages/closer/components/FirstSteps/steps/FeaturesStep.tsx',
        'packages/closer/constants/featureFlags.ts',
      ],
    ],
    [
      'getEffectiveAllowedConfigs',
      [
        'packages/closer/constants/featureFlags.ts',
        'packages/closer/pages/admin/config.tsx',
      ],
    ],
  ])('only the admin config screens use %s', (name, allowed) => {
    const users = ['packages/closer', 'apps']
      .flatMap((dir) => listSources(join(REPO_ROOT, dir)))
      .filter((path) =>
        new RegExp(`\\b${name}\\b`).test(readFileSync(path, 'utf8')),
      )
      .map((path) => relative(REPO_ROOT, path))
      .sort();

    expect(users).toEqual(allowed);
  });
});
