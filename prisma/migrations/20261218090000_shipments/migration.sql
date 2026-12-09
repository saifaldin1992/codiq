-- Phase 33 (ق-271), first slice: the shipment as its own record.
--
-- Until now a parcel lived as four columns on the order (ق-246): courier,
-- waybill, when it left, when its cash came back. Phase 25a will bring carrier
-- integrations, split parcels and re-sends, and none of that fits on one order
-- row. This migration moves those four facts into `shipments` as the order's
-- FIRST shipment (sequence 1), and keeps the order's columns as the source of
-- writes for now.
--
-- The order columns remain the WRITE path and every current reader stays on
-- them; a trigger mirrors them into the shipment on every change, so the two
-- cannot drift while the readers move over one at a time. When the last reader
-- has moved, the direction flips and the order columns go. Until then nothing
-- a merchant sees changes.

BEGIN;

CREATE TABLE shipments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id UUID NOT NULL REFERENCES stores (id) ON DELETE CASCADE,
  order_id UUID NOT NULL,
  sequence SMALLINT NOT NULL DEFAULT 1,
  courier_name TEXT,
  tracking_number TEXT,
  status TEXT NOT NULL,
  handed_over_at TIMESTAMPTZ(3),
  cod_collected_at TIMESTAMPTZ(3),
  created_at TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
  CONSTRAINT shipments_order_fkey FOREIGN KEY (order_id, store_id)
    REFERENCES store_orders (id, store_id) ON DELETE CASCADE,
  CONSTRAINT shipments_sequence_positive CHECK (sequence >= 1),
  CONSTRAINT shipments_status_check CHECK (status IN ('pending', 'handed_over', 'cod_collected')),
  -- The status is a function of the moments, never a second truth beside them.
  CONSTRAINT shipments_status_matches CHECK (
    (status = 'cod_collected') = (cod_collected_at IS NOT NULL)
    AND (status = 'handed_over') = (handed_over_at IS NOT NULL AND cod_collected_at IS NULL)
  )
);
CREATE UNIQUE INDEX shipments_order_sequence_uq ON shipments (order_id, sequence);
CREATE INDEX shipments_store_handed_over_idx ON shipments (store_id, handed_over_at);

CREATE FUNCTION codiq_order_shipment_mirror() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.courier_name IS NULL AND NEW.tracking_number IS NULL
     AND NEW.handed_over_at IS NULL AND NEW.cod_collected_at IS NULL THEN
    DELETE FROM shipments WHERE order_id = NEW.id AND sequence = 1;
    RETURN NEW;
  END IF;
  INSERT INTO shipments AS s (store_id, order_id, sequence, courier_name, tracking_number,
                              status, handed_over_at, cod_collected_at)
  VALUES (NEW.store_id, NEW.id, 1, NEW.courier_name, NEW.tracking_number,
          CASE WHEN NEW.cod_collected_at IS NOT NULL THEN 'cod_collected'
               WHEN NEW.handed_over_at IS NOT NULL THEN 'handed_over'
               ELSE 'pending' END,
          NEW.handed_over_at, NEW.cod_collected_at)
  ON CONFLICT (order_id, sequence) DO UPDATE SET
    courier_name = EXCLUDED.courier_name,
    tracking_number = EXCLUDED.tracking_number,
    status = EXCLUDED.status,
    handed_over_at = EXCLUDED.handed_over_at,
    cod_collected_at = EXCLUDED.cod_collected_at,
    updated_at = now();
  RETURN NEW;
END
$$;

CREATE TRIGGER store_orders_shipment_mirror
  AFTER INSERT OR UPDATE OF courier_name, tracking_number, handed_over_at, cod_collected_at
  ON store_orders
  FOR EACH ROW EXECUTE FUNCTION codiq_order_shipment_mirror();

-- Backfill: every order that already carries any of the four facts.
INSERT INTO shipments (store_id, order_id, sequence, courier_name, tracking_number,
                       status, handed_over_at, cod_collected_at)
SELECT store_id, id, 1, courier_name, tracking_number,
       CASE WHEN cod_collected_at IS NOT NULL THEN 'cod_collected'
            WHEN handed_over_at IS NOT NULL THEN 'handed_over'
            ELSE 'pending' END,
       handed_over_at, cod_collected_at
  FROM store_orders
 WHERE courier_name IS NOT NULL OR tracking_number IS NOT NULL
    OR handed_over_at IS NOT NULL OR cod_collected_at IS NOT NULL;

COMMIT;
