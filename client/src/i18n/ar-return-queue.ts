/** The merchant's side of a return (ق-315, ق-479): the queue, its questions and the window. */
export const arReturnQueue = {
  "returns.call": "اتصل بالزبون",
  "returns.approveExchange": "وافق وأرسل البديل",
  "returns.approveRefund": "وافق وأرجِع",
  "returns.ask.refund": "هل تريد إرجاع الطلب {number}؟ قيمته {amount}.",
  "returns.ask.refundDetail":
    "يُعكس ماله في سجلك المالي فوراً، ولا يمكن التراجع. " +
    "بعدها تنتظر قطعه في «فحص المرتجعات» حتى تعيدها إلى الرف أو تشطبها.",
  "returns.ask.refundLate":
    "انتهت مهلة العكس التلقائي، فماله يحتاج تسوية من إدارة كودك، ولا يمكن التراجع. " +
    "بعدها تنتظر قطعه في «فحص المرتجعات» حتى تعيدها إلى الرف أو تشطبها.",
  "returns.ask.exchange": "هل تريد إرسال بديل عن الطلب {number}؟",
  "returns.ask.exchangeDetail":
    "يُنشأ طلب جديد بلا ثمن وتُحجز قطعه من المخزون. " +
    "حين يصل إلى الزبون تظهر القطع الأولى في «فحص المرتجعات».",
  "returns.done.refund": "أُرجع الطلب {number}. قطعه بانتظار قرارك في «فحص المرتجعات».",
  "returns.done.exchange":
    "أُنشئ طلب بديل عن الطلب {number}، وهو بين طلباتك الجديدة. " +
    "حين يصل إلى الزبون تظهر القطع الأولى في «فحص المرتجعات».",
  "returns.inspect": "افتح «فحص المرتجعات»",
  "returns.exchangeNote":
    "طلب «استبدال» لا يُرجع الطلب الأصليّ ولا يعكس ماله: " +
    "الموافقة تُنشئ طلباً جديداً بلا ثمن يمرّ بالتوصيل، بشرط توفّر المخزون. " +
    "وحين يصل إلى الزبون تظهر القطع الأولى في «فحص المرتجعات».",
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
