/**
 * One order's status in the merchant's own numbers (the home and the analytics). Imported directly
 * by those screens, so the entry bundle does not carry it.
 */
export const orderStatusWord: Record<string, string> = {
  new: "جديد",
  processing: "قيد المعالجة",
  preparation: "قيد التجهيز",
  out_for_delivery: "قيد التوصيل",
  completed: "مكتمل",
  cancelled: "ملغى",
  rejected: "مرفوض",
  returned: "مرتجع",
};
