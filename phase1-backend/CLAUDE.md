# The server (`phase1-backend/src`)

Express on PostgreSQL through Prisma. New features live in `phase1-backend/src/modules/` (one
folder each: routes, service, schema; see `phase1-backend/src/modules/README.md`); older code
is in `phase1-backend/src/services/` and `phase1-backend/src/http/routes/`.

- Store data is read through the tenant router, never straight from the shared client
  (`pnpm tenant:routing`).
- A body is parsed with a zod schema (`parseOrThrow`); a bad field answers 422.
- A write route calls `requireTrustedWriteOrigin` (`pnpm csrf:guard`).
- Periodic work registers with the scheduler (`phase1-backend/src/jobs/scheduler.ts`); no
  `setInterval` elsewhere.
- Days are Baghdad days (`baghdadDay()`), never the database's `current_date`.
- Logs go through `phase1-backend/src/logging/logger.ts`; secrets are redacted there.
- A server file stays under 400 non-blank lines (`pnpm shape:guard`).
- See `docs/ARCHITECTURE.md` and the generated `docs/CODE_MAP.md`.
