/**
 * Mirrors PERMISSION_CODES in phase1-backend/src/auth/staff-permissions.ts (the server source of
 * truth). Split from navigation.ts (ق-365) so the menu could take a group without growing.
 */
export type StorePermissionCode =
  | "catalog.products.view"
  | "catalog.products.create"
  | "catalog.products.update"
  | "catalog.products.delete"
  | "catalog.categories.manage"
  | "inventory.update"
  | "orders.view"
  | "orders.update"
  | "customers.view"
  | "customers.manage"
  // PG-2. `catalog.trash.restore` also requires the permission governing what is restored
  // (`team.manage` for a seat, `settings.manage` for a coupon) — TRASH_GOVERNING_PERMISSION.
  | "catalog.trash.view"
  | "catalog.trash.restore"
  | "catalog.audit.view"
  | "pos.sell"
  | "pos.return"
  | "catalog.costs.manage"
  | "messages.reply"
  | "team.manage"
  | "settings.manage";
