-- ق-537: whether shoppers see how many are left of a product, and how many were sold.
SET lock_timeout = '5s';

ALTER TABLE stores
  ADD COLUMN show_stock_left boolean NOT NULL DEFAULT false,
  ADD COLUMN show_sold_count boolean NOT NULL DEFAULT false;
