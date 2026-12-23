/**
 * ق-408 → ق-415 — the account between a merchant and Codiq: his wallet, the settlements, the
 * payments, the renewal, and the outcome of a change of plan. Imported directly by the finance
 * screens (they load lazily), so the entry bundle does not carry them.
 */
export const arAccount = {
  amount: "{amount} د.ع",
  minus: "− {amount} د.ع",

  // «محفظتي»
  wallet: "محفظتي",
  youOwe: "عليك لـ Codiq",
  owesYou: "لك عند Codiq",
  youOweHint: "الاشتراك وعمولة طلبات السوق، مطروحاً منهما ما لك عند Codiq.",
  owesYouHint:
    "أونلاين من زبائنك أو كوبونات تحمّلتها Codiq، بعد العمولة والاشتراك. ينتقل للفترة القادمة.",
  evenHint: "لا شيء عليك الآن.",
  subscription: "اشتراك «{plan}»",
  subscriptionPaid: "مدفوع حتى {date}",
  subscriptionFree: "مجاني",
  commission: "عمولة طلبات السوق",
  opening: "باقٍ من قبل {date}",
  openingYouOwe: "عليك {amount} د.ع",
  openingOwesYou: "لك {amount} د.ع",
  held: "دفعه الزبائن أونلاين",
  coupons: "كوبونات تحمّلتها Codiq",
  since: "العمولة من {from} حتى اليوم",
  sinceStart: "العمولة من بداية نشاطك",
  cashNote: "نقد التوصيل لك: تستلمه من شركة التوصيل مباشرة ولا يمرّ بـ Codiq.",
  cashLink: "شاهد ما عند كل شركة",
  loadFailed: "تعذر تحميل المحفظة.",

  // التسويات
  ledger: "حركة طلباتك — سجل لا يُعدَّل",
  settlements: "التسويات",
  noSettlements: "لا توجد تسويات بعد. تُسجَّل عند إغلاق كل فترة.",
  settledLine: "{orders} طلب · عمولة {commission} د.ع",
  accountOpening: "الرصيد قبلها",
  accountNet: "صافي الفترة",
  accountClosing: "الرصيد بعدها",
  periodOwes: "على التاجر عن هذه الفترة",
  periodOwed: "للتاجر عن هذه الفترة",
  settledCoupons: "منها كوبونات تحمّلتها Codiq: {amount} د.ع",
  heOwes: "على التاجر {amount} د.ع",
  owesHim: "للتاجر {amount} د.ع",
  even: "صفر",
  settleSum:
    "مبيعات {sales} + توصيل {delivery} − نقاط {points}{received} − عمولة {commission} · {orders} طلب",
  settleCoupons: "منها {amount} د.ع كوبونات السوق: دفعها المتسوّقون أقلّ، وتتحمّلها المنصّة للتاجر.",
  settleConfirm: "تأكيد التسوية",
  settleThenPay: "التسوية تُغلق الفترة. والمبلغ المدفوع يُسجَّل من «الدفعات».",
  settled: "سُجّلت تسوية «{merchant}» حتى {date}. الرصيد الآن: {balance}.",
  reportOwes: "على التجار (صافي)",
  reportOwed: "للتجار (صافي)",

  // الدفعات
  payments: "الدفعات",
  noPayments: "لا توجد دفعات مسجّلة.",
  fromYou: "دفعتَ لـ Codiq",
  toYou: "دفعت لك Codiq",
  fromMerchant: "دفع التاجر",
  toMerchant: "دفعنا للتاجر",
  forSubscription: "اشتراك {months} شهر",
  forAccount: "حساب العمولة",
  corrected: "مُصحَّحة، لا تُحتسب",
  recordedBy: "سجّلها {name}",
  reference: "رقم الحوالة {ref}",
  record: "تسجيل دفعة",
  recordButton: "سجّل الدفعة",
  recorded: "سُجّلت الدفعة: {amount} د.ع.",
  direction: "من دفع",
  amountLabel: "المبلغ",
  method: "طريقة الدفع",
  paidOn: "تاريخ الدفع",
  referenceLabel: "رقم الحوالة (اختياري)",
  noteLabel: "ملاحظة (اختياري)",
  accountNow: "الحساب الآن: {balance}",
  accountPlan: "منه اشتراك مستحقّ {plan} د.ع، وحساب الطلبات: {orders}.",
  accountNetPaid: "إن دفع الصافي: سجّل دفعة الاشتراك كاملة، ثم «دفعنا للتاجر» بما طُرح منها.",
  correct: "تصحيح",
  correctAsk: "ما الخطأ في هذه الدفعة؟",
  correctDetail: "تبقى الدفعة في السجل مع سبب التصحيح، ويعود الرصيد كما كان قبلها.",
  correctSubscriptionDetail:
    "تبقى الدفعة في السجل مع سبب التصحيح، ويصير موعد الاشتراك كما لو لم تُكتب.",
  recordedPlan: "سُجّلت دفعة {amount} — والمتجر يعمل للزبائن إن كان معلَّقاً.",
  correctedNotice: "صُحّحت الدفعة.",
  cancel: "إلغاء",
  failed: "خطأ غير متوقع.",

  // التجديد
  nextPayment: "موعد الدفع {date} · {price} للشهر",
  coming: "من يوم {date}، مع التجديد، يتغيّر اشتراكك. وحتى ذلك اليوم يبقى كما هو:",
  comingWithPayment: "الدفعة القادمة تبدأ فترة جديدة من يومها، ومعها يتغيّر اشتراكك:",
  comingPaid: "دفعتَ الفترة القادمة، ومن يوم {date} يتغيّر اشتراكك. وحتى ذلك اليوم يبقى كما هو:",
  termsPrice: "سعر الشهر {to}، وهو الآن {from}.",
  termsChange: "{label}: {to}، وهو الآن {from}.",
  termsOpen: "متاح",
  termsShut: "غير متاح",
  monthPrice: "سعر الشهر {price}",
  versionPublished: "نُشر الإصدار {version}، وبه يشترك الجدد. {renewal}",
  versionRenewal:
    "والمشترك الحالي يصله بريد به وينتقل إليه عند تجديده، إن كان بعد {days} أيام أو أكثر.",
  olderVersions: "{count} مشترك على إصدار أقدم، ينتقلون إلى الحالي عند التجديد.",

  // تغيير الباقة
  changeAsk: "تنقل «{merchant}» إلى خطة «{plan}»؟",
  changeButton: "انقل الآن",
  changeConverted: "له {remaining} يوماً مدفوعاً على «{from}»، تساوي {converted} يوماً على «{plan}».",
  changeLost: "له {remaining} يوماً مدفوعاً على «{from}»، والخطة المجانية لا تحملها فتنتهي الآن.",
  changeTrial: "تنتهي تجربته المجانية الآن بدل {date}.",
  changePaid: "تُسجَّل دفعة شهر: {amount} د.ع.",
  changeUntil: "يصبح مدفوعاً حتى {date}.",
  changeDue: "الدفعة مستحقّة الآن، والمتجر يعمل أيام الإمهال السبعة.",
  changeStillLate: "يبقى متأخّراً من {date} حتى تُسجَّل دفعة.",
  changeFree: "الخطة المجانية لا تُدفع.",
};

/** The seven ways money moves between a merchant and Codiq; the server checks the same list. */
export const arPaymentMethods = {
  cash: "نقداً",
  zaincash: "زين كاش",
  asiahawala: "آسيا حوالة",
  fib: "FIB",
  qicard: "كي كارد",
  bank_transfer: "حوالة مصرفية",
  other: "طريقة أخرى",
};
