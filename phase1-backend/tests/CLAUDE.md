# The tests (`phase1-backend/tests`)

Kinds, by file name: `*.unit.mjs` (no database), `*.integration.*` (a real PostgreSQL),
`*.browser-acceptance.mjs` (Chromium through Playwright), `*.guard.mjs` (a rule read from the
source). Details in `docs/TESTING.md`.

- Every file runs in CI: a package script plus a step in `.github/workflows/ci.yml`
  (`pnpm ci:wiring`).
- A suite that touches a database first proves it is a test one
  (`phase1-backend/tests/helpers/test-database-guard.ts`, `pnpm test-db-safety:guard`).
- HTTP calls use `phase1-backend/tests/helpers/json-request.mjs` instead of a local copy.
- No literal dates; derive them from `Date.now()` (`pnpm clock:guard`).
- A new guard gets a proof in `tools/guard-proofs.json` (`pnpm guard:proofs`).
- Money, stock and isolation rules have planted mutants in `tools/mutants.json`, run weekly
  (`pnpm mutation:check`).
