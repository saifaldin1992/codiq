/** What each store permission is called on the team screen and on the staff member's own. */
import type { StorePermissionCode } from "@/config/store-permission-codes";

export const PERMISSION_LABELS: Record<StorePermissionCode, string> = {
  "catalog.products.view": "عرض المنتجات",
  "catalog.products.create": "إضافة منتج",
  "catalog.products.update": "تعديل منتج",
  "catalog.products.delete": "حذف منتج",
  "catalog.costs.manage": "الكلفة والربح",
  "catalog.categories.manage": "إدارة التصنيفات",
  "inventory.update": "تحديث المخزون",
  "orders.view": "عرض الطلبات",
  "orders.update": "تحديث الطلبات",
  "customers.view": "عرض الزبائن",
  "customers.manage": "إضافة زبون يدوياً",
  // PG-2: store_manager-only by role — a store_staff member must not read the log that names
  // whoever removed him, nor undo a removal. `catalog.trash.restore` is the ENTRY fee only: a
  // coupon also needs settings.manage and a team seat also needs team.manage (ح-3).
  "catalog.trash.view": "عرض سلة المحذوفات",
  "catalog.trash.restore": "استعادة من سلة المحذوفات",
  "catalog.audit.view": "عرض سجل النشاط",
  "pos.sell": "البيع على الكاشير",
  "pos.return": "الإرجاع من الكاشير",
  "messages.reply": "الرد على رسائل الزبائن",
  "team.manage": "إدارة الفريق",
  "settings.manage": "إدارة الإعدادات",
};
