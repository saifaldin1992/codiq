# Codiq — read this first

An Arabic-first commerce platform for Iraq: merchant dashboards, storefronts, a marketplace and an
offline till, on one Express server (`server/index.ts`, `phase1-backend/src`) and one React client
(`client/src`). Area notes: `client/CLAUDE.md`, `phase1-backend/CLAUDE.md`,
`phase1-backend/tests/CLAUDE.md`, `prisma/CLAUDE.md`.

## Where the truth lives

- `docs/PROJECT_STATE.md` — what is live now. Start here.
- `docs/DECISIONS_LEDGER.md` — every decision, one row each (ق-N). Add a row for every change.
- `docs/OPERATING_GUIDE.md` — how work is done here.
- `docs/GUARDS_AND_RATCHETS.md` — every guard, and the command that runs it.
- `docs/BASELINES.md` — the measured numbers (bundle, test times, code size), dated.
- `docs/CONVENTIONS.md`, `docs/ARCHITECTURE.md`, `docs/CODE_MAP.md` (generated).

## House rules

- A fix comes with a test seen failing before it and passing after.
- Product behaviour changes need the owner's yes; wording does not.
- A guard or budget that fails means fix the code. Never raise the baseline to pass.
- After a change, run `pnpm openapi:generate`, `node tools/code-map.mjs` and the guards; commit
  messages that start `feat` or `fix` bump the version via `node tools/bump-version.mjs`.
- A push to a working branch runs `pnpm test:fast`; main, release and pull requests run the
  full `.github/workflows/ci.yml`.
