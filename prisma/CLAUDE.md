# The database (`prisma`)

`prisma/schema.prisma` is the model; `prisma/migrations/` is what actually runs, in order.

- A migration is a new folder; a released one is never edited. `prisma/migrations/RELEASED`
  names the last one in production.
- A migration after it that drops a table, or adds NOT NULL with no default, must be reviewed
  in `prisma/migrations/ROLLBACK_REVIEWED.json` (`pnpm rollback:guard`).
- A new migration is one transaction whose first statement is `SET lock_timeout = '5s';`: it
  gives way to the sales it meets and runs again (ق-461). The same guard holds it.
- A keyset list needs its `(ordering column, id)` index, named in
  `phase1-backend/tests/keyset-index.map.json` (`pnpm keyset:guard`).
- Apply locally with `pnpm phase1:db:migrate`. Never point a script at production.
