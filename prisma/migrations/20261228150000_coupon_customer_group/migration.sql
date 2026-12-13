-- Ideas study ت-2 (second half): a coupon may be kept for ONE customer group of its store. NULL
-- is every customer, as before. The composite key keeps the group inside the coupon's store.
--
-- RESTRICT, not SET NULL: a group dropped under a live coupon would quietly open that coupon to
-- every customer. The service refuses to delete a group a live coupon is kept for, and for a
-- trashed coupon it clears the group and marks it to come back paused, before the delete.
ALTER TABLE coupons ADD COLUMN customer_group_id uuid NULL;

ALTER TABLE coupons
  ADD CONSTRAINT coupons_customer_group_fk FOREIGN KEY (customer_group_id, store_id)
  REFERENCES customer_groups (id, store_id) ON DELETE RESTRICT;

CREATE INDEX coupons_customer_group_idx ON coupons (customer_group_id);
