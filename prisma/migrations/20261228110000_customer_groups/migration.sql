-- Ideas study ت-2 — customer groups the merchant keeps by hand (VIP, wholesale, …).
--
-- A group belongs to one store; a member is one of that store's customers. Both foreign keys
-- carry store_id, so a group can never hold another store's customer. A name is unique per store
-- whatever its letter case or surrounding spaces.
CREATE TABLE customer_groups (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id uuid NOT NULL REFERENCES stores(id) ON DELETE CASCADE,
  name text NOT NULL,
  created_at timestamptz(3) NOT NULL DEFAULT now(),
  CONSTRAINT customer_groups_name_length CHECK (char_length(btrim(name)) BETWEEN 1 AND 60),
  CONSTRAINT customer_groups_id_store_uq UNIQUE (id, store_id)
);
CREATE UNIQUE INDEX customer_groups_store_name_uq ON customer_groups (store_id, lower(btrim(name)));

CREATE TABLE customer_group_members (
  group_id uuid NOT NULL,
  customer_id uuid NOT NULL,
  store_id uuid NOT NULL,
  created_at timestamptz(3) NOT NULL DEFAULT now(),
  PRIMARY KEY (group_id, customer_id),
  CONSTRAINT customer_group_members_group_fk FOREIGN KEY (group_id, store_id)
    REFERENCES customer_groups (id, store_id) ON DELETE CASCADE,
  CONSTRAINT customer_group_members_customer_fk FOREIGN KEY (customer_id, store_id)
    REFERENCES customers (id, store_id) ON DELETE CASCADE
);
CREATE INDEX customer_group_members_group_store_idx ON customer_group_members (group_id, store_id);
CREATE INDEX customer_group_members_customer_store_idx
  ON customer_group_members (customer_id, store_id);
