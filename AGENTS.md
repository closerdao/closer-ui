# closer-ui (for agents)

Next.js monorepo (`pnpm`, `turbo`, Node 24) powering the Closer village web apps (`tdf`, `earthbound`, `lios`, `village-app`, `closer`).

## Repo rules

- **Public repository:** use neutral product wording in PR titles, bodies, branch names, commit messages, and code comments.
- **Branching & merging:** branch from `origin/develop` (hotfixes from `origin/main`). Merge PRs with a merge commit (`--merge`), not squash.
- **Guest booking flow:** active code lives in `packages/closer/pages/stay/` (backed by `closer-api-trpc`). Legacy `/bookings/[slug]/*` was removed; do not reintroduce `platform.bookings.*` writes.

## Checks

- Run fast, package-scoped checks locally; let CI run full builds and suites:
  - Typecheck: `pnpm --filter <pkg> typecheck` (run `pnpm --filter closer build:locales build:config` first if schemas or locales changed)
  - Lint and format: `pnpm lint` and `pnpm format` (oxlint and oxfmt, repo-wide)
  - Targeted tests: `pnpm --filter <pkg> test -- <path/to/file.test.ts>`
- Pre-commit (husky) runs `pnpm lint && pnpm format:check` on the whole repo; `pnpm format` fixes formatting. Never commit with `--no-verify`.

## Locales & branding

- Add new shared locale keys to `packages/closer/locales/base-en.json` and every sibling base locale that carries the neighbouring keys (use English text; do not hand-translate).
- `apps/village-app` builds in one language, `NEXT_PUBLIC_DEFAULT_LANGUAGE` (`en` | `pt` | `pl`, see `apps/village-app/languages.cjs`); untranslated keys fall back to English.
- Keep village-specific branding out of shared config defaults (`packages/closer/__tests__/noBrandDefaults.test.ts` guards this).
