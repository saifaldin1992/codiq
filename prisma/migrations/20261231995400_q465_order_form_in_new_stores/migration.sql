-- ق-465 (ق-395) — the order form on the product page is on in every store opened from now. The
-- stores already open keep what they have: a column default touches no row.
--
-- rollback: the released code reads and writes all three modes; only the default differs.
SET lock_timeout = '5s';

ALTER TABLE stores ALTER COLUMN product_landing_mode SET DEFAULT 'all';
