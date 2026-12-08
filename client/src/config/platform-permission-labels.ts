/** Mirrors PERMISSION_CODES in phase1-backend/src/auth/platform-permissions.ts. */
export type PlatformPermissionCode =
  | "overview.view"
  | "registrations.approve"
  | "merchants.manage"
  | "plans.manage"
  | "finance.view"
  | "finance.settle"
  | "orders.oversee"
  | "brand.manage"
  | "audit.view"
  // ق-249 (المرحلة 29)
  | "services.manage"
  | "availability.manage"
  // Messaging ر-ب (ق-264)
  | "merchants.message"
  | "messages.moderate";

/** What each platform permission is called on the team screen (one name per code, ق-249, ق-264). */
export const PERMISSION_LABELS: Record<PlatformPermissionCode, string> = {
  "overview.view": "عرض النظرة العامة",
  "registrations.approve": "الموافقة على طلبات التسجيل",
  "merchants.manage": "إدارة التجار والمتاجر",
  "plans.manage": "إدارة الخطط والاشتراكات",
  "finance.view": "عرض المالية",
  "finance.settle": "تنفيذ التسويات",
  "orders.oversee": "الإشراف على الطلبات",
  "brand.manage": "إدارة هوية المنصة",
  "audit.view": "عرض سجل التدقيق",
  "services.manage": "إدارة الخدمات والقدرات",
  "availability.manage": "تجاوزات الإتاحة",
  "merchants.message": "مراسلة المتاجر والإعلانات",
  "messages.moderate": "البلاغات والمحادثات المرفوعة",
};

export const ROLE_LABELS = {
  registrations_admin: "مشرف تسجيلات",
  accountant: "محاسب",
  supervisor: "مشرف عام",
} as const;
