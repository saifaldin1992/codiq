-- ق-413 — the cash of a delivered order is with whoever delivered it until the merchant says where
-- it went: to him («استلمت النقد»), or back to the shopper with a returned order («رجع للزبون»).
-- A delivered order brings cash whether or not anyone wrote the courier's name on it.
ALTER TABLE "store_orders" ADD COLUMN "cod_refunded_at" timestamptz(3);

ALTER TABLE "store_orders" ADD CONSTRAINT "store_orders_cod_after_delivery"
  CHECK ("cod_collected_at" IS NULL OR "status" IN ('completed', 'returned')) NOT VALID;
ALTER TABLE "store_orders" VALIDATE CONSTRAINT "store_orders_cod_after_delivery";
ALTER TABLE "store_orders" ADD CONSTRAINT "store_orders_cod_refunded"
  CHECK ("cod_refunded_at" IS NULL OR ("status" = 'returned' AND "cod_collected_at" IS NULL)) NOT VALID;
ALTER TABLE "store_orders" VALIDATE CONSTRAINT "store_orders_cod_refunded";

-- rollback: ALTER TABLE store_orders ADD CONSTRAINT store_orders_cod_after_handover
--   CHECK (cod_collected_at IS NULL OR handed_over_at IS NOT NULL) NOT VALID;
ALTER TABLE "store_orders" DROP CONSTRAINT "store_orders_cod_after_handover";
