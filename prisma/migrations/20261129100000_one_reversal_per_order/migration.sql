-- Review batch 12: an order is reversed in the ledger at most once.
--
-- A return subtracts the completion's amounts (`order_returned`, or the owner's
-- `manual_adjustment` for a late one). Two reversals of one order subtract the money twice from
-- the merchant's payout, and the table is append-only. The code checks first, under a lock on
-- the order — but removing that lock on purpose (review batch 12) let two clicks at once write
-- two reversals, and nothing in the database refused the second. Now it does. `returned` is a
-- final order state, so one reversal per order is the whole of the rule.

CREATE UNIQUE INDEX ledger_entries_one_reversal_per_order
  ON ledger_entries (order_id)
  WHERE entry_type IN ('order_returned', 'manual_adjustment');
