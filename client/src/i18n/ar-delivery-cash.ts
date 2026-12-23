/**
 * ق-408, ق-413 — «نقد التوصيل»: what each company holds of the merchant's cash now, the orders
 * behind it, and the movement of the parcels in the chosen days. Imported directly by the screen
 * (it loads lazily), so the entry bundle does not carry it.
 */
export const arDeliveryCash = {
  intro: "النقد الذي قبضته شركات التوصيل عن طلباتك ولم يصلك بعد، مهما كان تاريخ الطلب.",
  refresh: "تحديث",
  showCourier: "طلبات شركة واحدة",
  allCouriers: "كل الناقلين",
  failed: "تعذر إتمام العملية.",
  loadFailed: "تعذر تحميل بيانات التسليم.",

  // ما عند الشركات الآن
  heldTotal: "عند شركات التوصيل الآن",
  noCourier: "بلا اسم شركة",
  since: "أقدمها من {date}",
  heldNone: "لا نقد لك عند شركات التوصيل.",

  // الطلبات التي لم يصل نقدها
  list: "طلبات لم يصلك نقدها ({count})",
  listHint:
    "علّم «استلمت النقد» لما وصلك. والطلب المرتجع بعد التسليم يبقى نقده على الشركة حتى تعلّم أين ذهب.",
  selectAll: "تحديد الكل",
  selectNone: "إلغاء التحديد",
  received: "استلمت النقد ({count})",
  refunded: "رجع للزبون ({count})",
  returned: "مرتجع",
  refundedAsk: "أعادت الشركة النقد إلى الزبون؟",
  refundedDetail: "ينزل {amount} د.ع من حساب الشركة عندك، ولا يُطلب منها بعد ذلك.",
  refundedConfirm: "نعم، رجع للزبون",
  markedReceived: "سُجّل استلام النقد عن {marked} من {requested} طلباً.",
  markedRefunded: "سُجّل رجوع النقد إلى الزبون عن {marked} من {requested} طلباً.",
  markFailed: "تعذر تسجيل العلامة.",
  listNone: "لا يوجد نقد ينتظر.",
  truncated: "يُعرض أول {shown} من {total}. علّم ما استلمته ثم حدّث لتظهر البقية.",

  // الحركة في المدّة
  movement: "حركة الطرود",
  movementHint: "المدة لهذا الجدول وبيان الشحنات فقط.",
  manifest: "بيان الشحنات (CSV)",
  from: "من",
  to: "إلى",
  courier: "الناقل",
  out: "طرود خرجت",
  arrived: "وصلت",
  collected: "حصّله الناقلون",
  colOut: "خرج",
  colArrived: "وصل",
  colReturned: "عاد",
  colInTransit: "في الطريق",
  colCollected: "حصّله",
  colReceived: "استلمتُه",
  colDifference: "الفرق",
  movementNone: "لم يُسلَّم طرد لناقل في هذه المدة. يُسجَّل الناقل عند نقل الطلب إلى «قيد التوصيل».",
};
