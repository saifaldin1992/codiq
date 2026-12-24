// ق-364: the codes are shared/platform/permission-codes.ts, the list the server enforces.
import type { PlatformPermissionCode } from "@shared/platform/permission-codes";
export type { PlatformPermissionCode };

/** What each platform permission is called on the team screen (one name per code, ق-249, ق-264). */
export const PERMISSION_LABELS: Record<PlatformPermissionCode, string> = {
  "overview.view": "عرض النظرة العامة",
  "registrations.approve": "الموافقة على طلبات التسجيل",
  "merchants.manage": "إدارة التجار والمتاجر",
  "plans.manage": "إدارة الباقات والاشتراكات",
  "finance.view": "عرض المالية",
  "finance.settle": "تنفيذ التسويات",
  "orders.oversee": "الإشراف على الطلبات",
  "brand.manage": "إدارة هوية المنصة",
  "audit.view": "عرض سجل التدقيق",
  "services.manage": "إدارة الخدمات والميزات",
  "availability.manage": "تجاوزات الإتاحة",
  "merchants.message": "مراسلة المتاجر والإعلانات",
  "messages.moderate": "البلاغات والمحادثات المرفوعة",
};

export const ROLE_LABELS = {
  registrations_admin: "مشرف تسجيلات",
  accountant: "محاسب",
  supervisor: "مشرف عام",
} as const;
