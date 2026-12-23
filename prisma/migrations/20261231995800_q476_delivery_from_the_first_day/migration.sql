-- ق-476 (الشغلة 24) — a store delivers from its first day: its nineteen rows start on, at one price
-- codiq suggests. `is_suggested` says a row still carries that price and its merchant has not
-- reviewed it. Rows already in the table are their merchant's own, so they are not suggested and
-- nothing in them changes.
--
-- rollback: the released code names none of this; the column's default answers for it.
SET lock_timeout = '5s';

ALTER TABLE delivery_rates ADD COLUMN is_suggested boolean NOT NULL DEFAULT false;
