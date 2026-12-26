/** The reasons the platform writes; a merchant's own adjustment note is shown as he typed it. */
export const arMovementReasons: Record<string, string> = {
  initial_stock: "رصيد افتتاحي",
  stock_table: "تعديل من جدول المخزون",
  stock_count: "تصحيح بعد الجرد",
  pos_sale: "بيع من الكاشير",
  pos_returned_restored: "مرتجع الكاشير أُعيد إلى المخزون",
  storefront_cod_completed: "طلب من المتجر اكتمل",
  storefront_returned_restored: "مرتجع من المتجر أُعيد إلى المخزون",
  storefront_returned_written_off: "مرتجع من المتجر شُطب (تالف)",
  storefront_reservation_expired: "انتهى حجز طلب لم يكتمل",
  digital_codes_added: "رموز أُضيفت",
  digital_code_removed: "رمز حُذف",
  digital_codes_only: "صار المخزون بعدد الرموز",
  digital_codes_handed: "رموز سُلّمت",
  digital_codes_sold: "رموز بيعت في طلب اكتمل",
  digital_codes_closed: "رموز سُلّمت في طلب أُلغي أو أُرجع",
  digital_delivered_cancelled: "رموز سُلّمت في طلب أُلغي",
};
