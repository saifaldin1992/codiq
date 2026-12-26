SET lock_timeout = '5s';
-- ق-522: pieces of a counter sale come back. One row for each time the customer came, with the
-- pieces under it. The till mints return_id, so a return sent twice is one return. A row with no
-- device is a return made from the orders page.
CREATE TABLE pos_returns (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id uuid NOT NULL REFERENCES stores(id) ON DELETE CASCADE,
  return_id uuid NOT NULL,
  order_id uuid NOT NULL,
  device_id uuid NULL,
  reason text NOT NULL,
  refund_iqd integer NOT NULL,
  actor_kind text NOT NULL,
  actor_id uuid NULL,
  created_at timestamptz(6) NOT NULL DEFAULT now(),
  CONSTRAINT pos_returns_key_unique UNIQUE (store_id, return_id),
  CONSTRAINT pos_returns_id_store_unique UNIQUE (id, store_id),
  CONSTRAINT pos_returns_order_store_fk
    FOREIGN KEY (order_id, store_id) REFERENCES store_orders(id, store_id) ON DELETE CASCADE,
  CONSTRAINT pos_returns_device_store_fk
    FOREIGN KEY (device_id, store_id) REFERENCES pos_devices(id, store_id) ON DELETE RESTRICT,
  CONSTRAINT pos_returns_refund_not_negative CHECK (refund_iqd >= 0)
);
CREATE INDEX pos_returns_order_idx ON pos_returns (order_id, created_at DESC);
CREATE INDEX pos_returns_device_idx ON pos_returns (store_id, device_id, created_at DESC);

CREATE TABLE pos_return_lines (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id uuid NOT NULL REFERENCES stores(id) ON DELETE CASCADE,
  pos_return_id uuid NOT NULL,
  order_item_id uuid NOT NULL REFERENCES order_items(id) ON DELETE CASCADE,
  quantity integer NOT NULL,
  damaged boolean NOT NULL DEFAULT false,
  CONSTRAINT pos_return_lines_return_store_fk
    FOREIGN KEY (pos_return_id, store_id) REFERENCES pos_returns(id, store_id) ON DELETE CASCADE,
  CONSTRAINT pos_return_lines_quantity_positive CHECK (quantity > 0)
);
CREATE INDEX pos_return_lines_return_idx ON pos_return_lines (pos_return_id);
CREATE INDEX pos_return_lines_item_idx ON pos_return_lines (order_item_id);

-- Its own permission, given by the merchant to whom they choose.
ALTER TABLE staff_membership_permission_overrides
  DROP CONSTRAINT staff_membership_permission_overrides_code;
ALTER TABLE staff_membership_permission_overrides
  ADD CONSTRAINT staff_membership_permission_overrides_code CHECK (permission_code IN (
    'catalog.products.view',
    'catalog.products.create',
    'catalog.products.update',
    'catalog.products.delete',
    'catalog.categories.manage',
    'inventory.update',
    'orders.view',
    'orders.update',
    'customers.view',
    'customers.manage',
    'team.manage',
    'settings.manage',
    'catalog.trash.view',
    'catalog.trash.restore',
    'catalog.audit.view',
    'pos.sell',
    'messages.reply',
    'pos.return'
  ));
ALTER TABLE store_roles DROP CONSTRAINT store_roles_permissions_known;
ALTER TABLE store_roles ADD CONSTRAINT store_roles_permissions_known CHECK (
  cardinality(permissions) >= 1 AND permissions <@ ARRAY[
    'catalog.products.view',
    'catalog.products.create',
    'catalog.products.update',
    'catalog.products.delete',
    'catalog.categories.manage',
    'inventory.update',
    'orders.view',
    'orders.update',
    'customers.view',
    'customers.manage',
    'settings.manage',
    'catalog.trash.view',
    'catalog.trash.restore',
    'catalog.audit.view',
    'pos.sell',
    'messages.reply',
    'pos.return'
  ]::text[]
);
