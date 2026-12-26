-- ق-540 (ق-391) — the codes a merchant is given once for finishing his store's first path: a line of
-- his credit like any other, and one for a merchant whatever he opens or finishes afterwards.
--
-- rollback: a kind the released code never writes; its balance is a sum and counts the line.
SET lock_timeout = '5s';

ALTER TABLE message_credit_entries DROP CONSTRAINT message_credit_entries_kind;
ALTER TABLE message_credit_entries ADD CONSTRAINT message_credit_entries_kind
  CHECK (kind IN ('order_code', 'sign_in_code', 'topup', 'returned', 'start_gift'));

ALTER TABLE message_credit_entries DROP CONSTRAINT message_credit_entries_shape;
ALTER TABLE message_credit_entries ADD CONSTRAINT message_credit_entries_shape CHECK (CASE kind
  WHEN 'topup' THEN extra_delta > 0 AND monthly_delta = 0 AND amount_iqd >= 0
    AND recorded_by_label IS NOT NULL AND request_id IS NOT NULL
    AND channel IS NULL AND code_id IS NULL AND reverses_id IS NULL
  WHEN 'start_gift' THEN extra_delta > 0 AND monthly_delta = 0 AND store_id IS NOT NULL
    AND amount_iqd IS NULL AND recorded_by_label IS NULL AND request_id IS NULL
    AND channel IS NULL AND code_id IS NULL AND reverses_id IS NULL
  WHEN 'returned' THEN extra_delta >= 0 AND monthly_delta >= 0 AND reverses_id IS NOT NULL
    AND amount_iqd IS NULL
  ELSE extra_delta <= 0 AND monthly_delta <= 0 AND store_id IS NOT NULL
    AND channel IS NOT NULL AND code_id IS NOT NULL AND reverses_id IS NULL
    AND amount_iqd IS NULL
END);

CREATE UNIQUE INDEX message_credit_entries_gift_once
  ON message_credit_entries(merchant_id) WHERE kind = 'start_gift';
