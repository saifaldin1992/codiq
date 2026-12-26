SET lock_timeout = '5s';
-- ق-532: seeing and writing what a product costs is a permission of its own, off for every employee
-- until the merchant turns it on.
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
    'pos.return',
    'catalog.costs.manage'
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
    'pos.return',
    'catalog.costs.manage'
  ]::text[]
);
