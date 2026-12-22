-- ق-401 — an index another index already covers costs every write and serves no read. Each one
-- dropped here is the opening column(s) of a wider index on the same table (named beside it).
DROP INDEX "customers_store_id_idx";                              -- customers_store_created_id_idx
DROP INDEX "customers_store_phone_idx";                           -- customers_store_phone_present_uq
DROP INDEX "delivery_rates_store_id_idx";                         -- delivery_rates_store_governorate_unique
DROP INDEX "notification_outbox_claim_idx";                       -- notification_outbox_claim_priority_idx
DROP INDEX "payment_methods_store_id_idx";                        -- payment_methods_store_code_unique
DROP INDEX "plan_features_plan_idx";                              -- plan_features_unique
DROP INDEX "platform_staff_permission_overrides_staff_idx";       -- …_overrides_unique
DROP INDEX "product_categories_store_idx";                        -- product_categories_store_parent_idx
DROP INDEX "products_store_id_idx";                               -- products_store_created_id_idx
DROP INDEX "staff_membership_permission_overrides_membership_idx"; -- …_overrides_unique
DROP INDEX "store_orders_store_id_idx";                           -- store_orders_store_created_id_idx
DROP INDEX "store_staff_memberships_store_id_idx";                -- store_staff_memberships_active_store_idx

-- A market shopper's rows across every store: his orders, points and requests start from it.
CREATE INDEX "customers_shopper_idx" ON "customers" ("shopper_id") WHERE "shopper_id" IS NOT NULL;
