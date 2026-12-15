-- Ideas study ج-10 — the store's own couriers (self-delivery): a name, a phone, and the
-- governorates each one covers. The order keeps the courier's NAME as it always has
-- (store_orders.courier_name, ق-246), so a courier removed from the list never rewrites a
-- parcel already handed over; the list only suggests the name and adds the phone to the
-- courier's statement. A name is unique per store whatever its letter case or spaces.
CREATE TABLE store_couriers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id uuid NOT NULL REFERENCES stores(id) ON DELETE CASCADE,
  name text NOT NULL,
  phone text,
  governorates text[] NOT NULL DEFAULT '{}',
  created_at timestamptz(3) NOT NULL DEFAULT now(),
  CONSTRAINT store_couriers_name_length CHECK (char_length(btrim(name)) BETWEEN 1 AND 120),
  CONSTRAINT store_couriers_phone_length CHECK (phone IS NULL OR char_length(phone) BETWEEN 7 AND 20),
  CONSTRAINT store_couriers_id_store_uq UNIQUE (id, store_id)
);
CREATE UNIQUE INDEX store_couriers_store_name_uq ON store_couriers (store_id, lower(btrim(name)));
