/** Decision ق-315 (س-8) — a return is an exchange or a refund, inside the store's own window. */
export const arReturns = {
  "returns.kindLegend": "ماذا تريد؟",
  "returns.kindExchange": "استبدال",
  "returns.kindExchangeHint": "يُرسل لك المتجر البديل بلا ثمن، ويستلم القطعة الأولى.",
  "returns.kindRefund": "استرداد",
  "returns.kindRefundHint": "تُعيد القطعة ويردّ لك المتجر المبلغ.",
  "returns.title": "طلب إرجاع",
  "returns.notInstant":
    "هذا طلب يُرسل إلى التاجر، وليس إرجاعاً فورياً. سيقرأ سببك ويوافق أو يرفض، وسيصلك ردّه هنا.",
  "returns.reasonLabel": "سبب الإرجاع (مطلوب)",
  "returns.reasonPlaceholder": "مثال: المقاس غير مناسب، أو المنتج وصل به عيب",
  "returns.send": "إرسال الطلب",
  "returns.cancel": "إلغاء",
  "returns.open": "اطلب إرجاعاً",
  "returns.sent": "أُرسل طلب الإرجاع إلى التاجر. تابع حالته من",
  "returns.myReturns": "إرجاعاتي",
  "returns.approvedExchange": "سيرسل لك المتجر البديل ويستلم القطعة الأولى.",
  "returns.approvedRefund": "سيتواصل معك المتجر لاستلام المنتج وردّ المبلغ.",
  "returns.approveExchange": "وافق وأرسل البديل",
  "returns.exchangeNote":
    "طلب «استبدال» لا يُرجع الطلب الأصليّ ولا يعكس ماله: " +
    "الموافقة تُنشئ طلباً جديداً بلا ثمن يمرّ بالتوصيل، بشرط توفّر المخزون.",
  "returns.exchangeSent": "طلب البديل {number}",
  "returns.window.title": "مدّة الإرجاع",
  "returns.window.body":
    "كم يوماً بعد التسليم يحقّ للزبون طلب الإرجاع. " +
    "من يوم إلى {max} يوماً — بعدها لا يُعكس المال تلقائياً.",
  "returns.window.days": "عدد الأيّام",
  "returns.window.save": "حفظ",
  "returns.window.saved": "حُفظت مدّة الإرجاع.",
  "returns.window.failed": "تعذّر حفظ مدّة الإرجاع.",
} as const;
