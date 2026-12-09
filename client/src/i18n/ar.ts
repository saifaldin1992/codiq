/**
 * Phase 22 — the Arabic catalog, the platform's base language. Every word a screen shows is
 * meant to live here, keyed by where it is used; English and Sorani fill a copy of this table
 * in P27-9 (ق-95). Screens move onto it as they are touched; pnpm i18n:guard counts the Arabic
 * still written inside the code and lets that number fall, never rise.
 */
export const ar = {
  "common.confirm": "تأكيد",
  "common.cancel": "إلغاء",
  "common.delete": "حذف",
  "menu.open": "فتح القائمة",
  "menu.close": "إغلاق القائمة",
  "menu.label": "القائمة",
} as const;

export type MessageKey = keyof typeof ar;
