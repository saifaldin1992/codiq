-- Review batch 12: an order is reversed in the ledger at most once.
--
-- A return subtracts the completion's amounts (`order_returned`, or the owner's
-- `manual_adjustment` for a late one). Two reversals of one order subtract the money twice from
-- the merchant's payout, and the table is append-only. The code checks first, under a lock on
-- the order — but removing that lock on purpose (review batch 12) let two clicks at once write
-- two reversals, and nothing in the database refused the second. Now it does. `returned` is a
-- final order state, so one reversal per order is the whole of the rule.
--
-- An old row must not block the deploy (the rule of the NOT VALID checks beside this one): two
-- clicks could write two reversals before review batch 2 added the lock, and a ledger line is
-- never removed. If any order already has two, the migration says which, in a WARNING, and the
-- index binds every reversal written FROM NOW ON; the code's own check (which sees the old
-- line) still refuses a third. Otherwise the index binds them all.

DO $$
DECLARE
  twice text;
  reversal text := $kinds$entry_type IN ('order_returned', 'manual_adjustment')$kinds$;
BEGIN
  SELECT string_agg(order_id::text, ', ') INTO twice
    FROM (SELECT order_id FROM ledger_entries
           WHERE entry_type IN ('order_returned', 'manual_adjustment')
           GROUP BY order_id HAVING count(*) > 1) d;
  IF twice IS NULL THEN
    EXECUTE format(
      'CREATE UNIQUE INDEX ledger_entries_one_reversal_per_order ON ledger_entries (order_id) WHERE %s',
      reversal);
  ELSE
    RAISE WARNING 'CODIQ: orders reversed twice before this migration (the money was subtracted twice — the owner decides each): %', twice;
    EXECUTE format(
      'CREATE UNIQUE INDEX ledger_entries_one_reversal_per_order ON ledger_entries (order_id) WHERE %s AND created_at >= %L',
      reversal, now());
  END IF;
END
$$;
