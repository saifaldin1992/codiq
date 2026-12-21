/**
 * ق-365 — the order screen's words for the delivery fields and the return reasons. Imported
 * directly by the orders screens (they load lazily), so the entry bundle does not carry them.
 */
export const arOrderReturns = {
  courier: "شركة التوصيل",
  courierPlaceholder: "مثال: شركة الفهد",
  tracking: "رقم البوليصة",
  trackingPlaceholder: "اختياري",
  handedOver: "سُلِّم للناقل {at}",
  cashCollected: " · استُلم نقده {at}",
  saveDelivery: "حفظ بيانات التوصيل",
  bulkTarget: "الحالة الهدف للإجراء الجماعي",
  bulkPick: "اختر الحالة الهدف",
  moveTo: "نقل إلى «{label}»",
  reasonLabel: "سبب الإرجاع",
  reasonPick: "اختر السبب…",
  reasonHint:
    "يُحسب على الزبون ما كان بفعله فقط (رفضٌ أو غيابٌ أو تراجع)، لا ما كان من المتجر أو التوصيل.",
  confirmReturn: "تأكيد الإرجاع",
  cancel: "تراجع",
  historyTitle: "سجل الحالة",
  historyEmpty: "لا توجد أحداث حالة مسجلة بعد.",
  historyReason: "السبب: {reason}",
  reasons: {
    refused_at_door: "رفض الزبون الاستلام",
    unreachable: "لم يردّ الزبون على الهاتف",
    not_at_address: "الزبون غير موجود في العنوان",
    wrong_address: "العنوان خاطئ أو ناقص",
    no_money: "لم يكن مع الزبون المبلغ",
    denies_ordering: "قال الزبون إنّه لم يطلب",
    late_delivery: "تأخّر التوصيل",
    damaged_in_transit: "تلف أثناء التوصيل",
    courier_issue: "مشكلة من المندوب أو شركة التوصيل",
    store_withdrew: "سحب المتجر الطلب (نفاد أو خطأ)",
    changed_mind: "غيّر الزبون رأيه بعد الاستلام",
    defective: "المنتج معيب أو تالف",
    not_as_described: "لا يطابق الوصف",
    wrong_size: "المقاس أو اللون غير مناسب",
    wrong_item_sent: "أُرسل منتج خاطئ",
    other: "سبب آخر",
    return_request: "طلب إرجاع قبله المتجر",
  },
} as const;
