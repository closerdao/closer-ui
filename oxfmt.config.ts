import { defineConfig } from 'oxfmt';

export default defineConfig({
  printWidth: 80,
  singleQuote: true,
  sortPackageJson: false,
  sortImports: {
    ignoreCase: false,
    customGroups: [
      { groupName: 'next', elementNamePattern: ['next/**'] },
      {
        groupName: 'react',
        elementNamePattern: ['react', 'react*', 'react*/**'],
      },
      { groupName: 'stripe', elementNamePattern: ['@stripe/**'] },
      { groupName: 'components', elementNamePattern: ['**/components/**'] },
      { groupName: 'alias', elementNamePattern: ['@/**'] },
    ],
    groups: [
      'next',
      'react',
      'alias',
      'stripe',
      'components',
      'unknown',
      ['parent', 'sibling', 'index'],
    ],
  },
  ignorePatterns: [
    '**/abis/',
    '**/public/**/*.css',
    '**/public/**/*.html',
    '**/public/mockServiceWorker.js',
    '**/public/sw.js',
    'docs/mockups/',
    'docs/prototypes/',
    'packages/closer/generated/',
    'pnpm-lock.yaml',
    // Emitted by closer-api-ts scripts/emit-types.ts; kept byte-exact so a re-emit diffs cleanly.
    'packages/closer/api/router.d.ts',
  ],
});
