-- Ideas study ع-3: roles the store names itself («خدمة العملاء», «موظّف طلبات») above the two
-- built-in ones. A custom role is a named set of permission codes; a staff member who holds one
-- has exactly its codes (then his own allow/deny overrides), instead of store_staff's four.
--
-- A custom role never carries team.manage: running the team stays with store_manager and the
-- merchant, so a role the store invents cannot hand out roles. The code list is the overrides
-- CHECK's list less that one code; widening PERMISSION_CODES widens both CHECKs.
CREATE TABLE store_roles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id uuid NOT NULL REFERENCES stores(id) ON DELETE CASCADE,
  name text NOT NULL,
  permissions text[] NOT NULL,
  created_at timestamptz(6) NOT NULL DEFAULT now(),
  updated_at timestamptz(6) NOT NULL DEFAULT now(),
  CONSTRAINT store_roles_id_store_unique UNIQUE (id, store_id),
  CONSTRAINT store_roles_name_shape CHECK (char_length(btrim(name)) BETWEEN 1 AND 60),
  CONSTRAINT store_roles_permissions_known CHECK (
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
      'messages.reply'
    ]::text[]
  )
);
CREATE UNIQUE INDEX store_roles_store_name_key ON store_roles (store_id, lower(btrim(name)));

-- The member's custom role, in his own store only (the composite key), and only on top of
-- store_staff: a store_manager already holds every code.
ALTER TABLE store_staff_memberships
  ADD COLUMN custom_role_id uuid NULL,
  ADD CONSTRAINT store_staff_memberships_custom_role_fk FOREIGN KEY (custom_role_id, store_id)
    REFERENCES store_roles (id, store_id) ON DELETE RESTRICT,
  ADD CONSTRAINT store_staff_memberships_custom_role_staff
    CHECK (custom_role_id IS NULL OR role_code = 'store_staff');
CREATE INDEX store_staff_memberships_custom_role_idx ON store_staff_memberships (custom_role_id)
  WHERE custom_role_id IS NOT NULL;
