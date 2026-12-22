-- ق-401 — an id that names a row is a foreign key, so it cannot name a row that is not there.
--
-- What stays without one, on purpose: an actor's id beside his kind (merchant, staff, owner — three
-- tables), an audited thing's id beside its type, ids another service minted, and the address a
-- checkout token was checked against (`db-foundation.integration` lists them).
ALTER TABLE "store_orders" ADD CONSTRAINT "store_orders_platform_coupon_wallet_id_fkey"
  FOREIGN KEY ("platform_coupon_wallet_id") REFERENCES "shopper_coupons" ("id") ON DELETE RESTRICT;
ALTER TABLE "shopper_coupons" ADD CONSTRAINT "shopper_coupons_used_order_id_fkey"
  FOREIGN KEY ("used_order_id") REFERENCES "store_orders" ("id") ON DELETE RESTRICT;
ALTER TABLE "shopper_points_entries" ADD CONSTRAINT "shopper_points_entries_order_id_fkey"
  FOREIGN KEY ("order_id") REFERENCES "store_orders" ("id") ON DELETE RESTRICT;
ALTER TABLE "wheel_spin_grants" ADD CONSTRAINT "wheel_spin_grants_order_id_fkey"
  FOREIGN KEY ("order_id") REFERENCES "store_orders" ("id") ON DELETE RESTRICT;
ALTER TABLE "wheel_wins" ADD CONSTRAINT "wheel_wins_wallet_id_fkey"
  FOREIGN KEY ("wallet_id") REFERENCES "shopper_coupons" ("id") ON DELETE RESTRICT;
-- A shopper may delete an address after claiming a prize to it; the win stays, without it.
ALTER TABLE "wheel_wins" ADD CONSTRAINT "wheel_wins_address_id_fkey"
  FOREIGN KEY ("address_id") REFERENCES "shopper_addresses" ("id") ON DELETE SET NULL;
CREATE INDEX "wheel_wins_address_idx" ON "wheel_wins" ("address_id") WHERE "address_id" IS NOT NULL;
-- The schema file said this one; no migration had written it (`pnpm db:drift`).
ALTER TABLE "conversation_ratings" ADD CONSTRAINT "conversation_ratings_store_id_fkey"
  FOREIGN KEY ("store_id") REFERENCES "stores" ("id") ON DELETE CASCADE;
