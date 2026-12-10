/**
 * Env-gated features vanished in the browser even though Vercel had
 * `NEXT_PUBLIC_FEATURE_BOOKING=true` and friends set.
 *
 * Next.js substitutes `NEXT_PUBLIC_*` vars with webpack's DefinePlugin, which
 * only rewrites literal member expressions; a computed read
 * (`process.env[name]`) survives into the bundle, where `process` is a polyfill
 * with `env = {}`. Jest runs in Node, where `process.env` is real, so behaviour
 * tests pass either way: these source-shape assertions are what guard the bug.
 *
 * Every feature env read lives in `utils/featureRegistry.ts`, so that file is
 * the one that has to keep the literal shape, and no other source may read a
 * feature flag except the few that deliberately stay literal.
 */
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

  it('keeps the env-only check out of everything but the admin config groups', () => {
    const importers = ['packages/closer', 'apps']
      .flatMap((dir) => listSources(join(REPO_ROOT, dir)))
      .filter((path) =>
        /\bisFeatureUnlockedByEnv\b/.test(readFileSync(path, 'utf8')),
      )
      .map((path) => relative(REPO_ROOT, path))
      .sort();

    expect(importers).toEqual([
      'packages/closer/constants/featureFlags.ts',
      'packages/closer/utils/featureRegistry.ts',
    ]);
  });
});
