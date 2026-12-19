-- ق-322 (second slice): when a deal hour's start was announced to followers' phones.
-- NULL until the first worker claims the slot; the claim is the one UPDATE that finds it NULL,
-- so two workers never announce the same hour twice.
ALTER TABLE market_deal_slots ADD COLUMN push_announced_at timestamptz;
