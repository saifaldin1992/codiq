-- The merchant finance report now pages its ledger entries by (created_at, id), so the column
-- takes the precision the cursor carries — the rule ق-242 set for every keyset column
-- (20260914090000_q242_keyset_cursor_precision). At microsecond precision a descending page
-- drops, silently, every entry sharing the boundary row's millisecond.
--
-- ALTER COLUMN TYPE rewrites the table but fires no row trigger, so ledger_entries_immutable
-- (BEFORE UPDATE OR DELETE) is untouched: the entries are rounded to the millisecond, not edited.
ALTER TABLE "ledger_entries" ALTER COLUMN "created_at" TYPE timestamptz(3);
