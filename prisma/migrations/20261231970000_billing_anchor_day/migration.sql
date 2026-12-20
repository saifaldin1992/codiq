-- ق-347 — a billed subscription keeps the day of the month it is due on. Paying early extends
-- from the due date by calendar months, clamped to the month's last day (31 January + 1 month is
-- 28 February). Without the day remembered, the clamp stuck: every month after February ended on
-- the 28th, a month paid in full and three days short. This column is that day (1–31).
--
-- NULL for a subscription billed before it (and for unbilled ones): the code falls back to the
-- due date's own day — what it did before — and writes the day with the next payment. Backfilled
-- from today's due date, the best record there is. Additive and nullable: the released code
-- neither names nor needs it.

ALTER TABLE merchant_subscriptions
  ADD COLUMN billing_anchor_day smallint NULL
    CONSTRAINT merchant_subscriptions_billing_anchor_day CHECK (billing_anchor_day BETWEEN 1 AND 31);

UPDATE merchant_subscriptions
   SET billing_anchor_day = EXTRACT(DAY FROM paid_through AT TIME ZONE 'UTC')::smallint
 WHERE paid_through IS NOT NULL;
