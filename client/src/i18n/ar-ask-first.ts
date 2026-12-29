/**
 * ق-491 — the question before an act that cannot be taken back, for `askFirst()`. They load with
 * the question's own window, the first time one is asked.
 *   ask     what is about to happen, naming the thing;
 *   detail  what it leaves behind, when that is not plain from the question;
 *   yes     the button that does it.
 */
type Question = { ask: string; detail?: string; yes: string };

const questions = {
  zeroPrice: {
    ask: "هل يُباع «{name}» بصفر دينار؟",
    detail: "يستطيع الزبون أن يطلبه بلا ثمن.",
    yes: "نعم، بصفر",
  },
  courier: {
    ask: "حذف المندوب «{name}»؟",
    detail: "تبقى طلباته السابقة باسمه.",
    yes: "حذف المندوب",
  },
  brand: {
    ask: "حذف العلامة «{name}»؟",
    detail: "تبقى منتجاتها، بلا علامة.",
    yes: "حذف العلامة",
  },
  platformBrand: {
    ask: "حذف العلامة «{name}» من السوق؟",
    detail: "تبقى المتاجر ومنتجاتها بعلاماتها، ويُفكّ ربطها بهذه العلامة.",
    yes: "حذف العلامة",
  },
  bundle: { ask: "حذف الحزمة «{name}»؟", detail: "تبقى منتجاتها كما هي.", yes: "حذف الحزمة" },
  group: { ask: "حذف المجموعة «{name}»؟", detail: "يبقى زبائنها كما هم.", yes: "حذف المجموعة" },
  sale: {
    ask: "إلغاء تخفيض «{name}»؟",
    detail: "يعود السعر الأصلي في متجرك فوراً.",
    yes: "إلغاء التخفيض",
  },
  reel: { ask: "حذف هذا الفيديو؟", detail: "يختفي من السوق أيضاً.", yes: "حذف الفيديو" },
  deal: {
    ask: "سحب عرض «{name}»؟",
    detail: "إن أردته بعدها فأرسله من جديد لموافقة السوق.",
    yes: "سحب العرض",
  },
  leaveMarket: {
    ask: "إخفاء متجرك من السوق؟",
    detail: "تختفي منتجاتك منه فوراً، والعودة تحتاج طلباً جديداً وموافقة السوق.",
    yes: "إخفاء المتجر",
  },
  till: {
    ask: "إلغاء ربط «{name}»؟",
    detail: "يتوقّف البيع على هذا الجهاز، وتبقى فواتيره السابقة.",
    yes: "إلغاء الربط",
  },
  writeOff: {
    ask: "تسجيل {name} تالفة؟",
    detail: "تخرج من المخزون ولا تعود إليه.",
    yes: "تسجيل التالف",
  },
  openMarket: {
    ask: "فتح السوق لكل الزوّار؟",
    detail: "يظهر للجميع في الموقع وفي محركات البحث، ولا يُغلق بعدها من هنا.",
    yes: "افتح السوق",
  },
  maintenance: {
    ask: "إلغاء هذه الصيانة؟",
    detail: "من وصله إشعار بها يصله إشعار بإلغائها.",
    yes: "إلغاء الصيانة",
  },
  storeMaintenance: { ask: "إلغاء هذه الصيانة؟", yes: "إلغاء الصيانة" },
  serviceOverride: {
    ask: "إلغاء تجاوز «{name}»؟",
    detail: "تعود الخدمة إلى حالتها العامّة فوراً.",
    yes: "إلغاء التجاوز",
  },
  flagRule: { ask: "حذف هذه القاعدة؟", detail: "يسري الحذف فوراً.", yes: "حذف القاعدة" },
  teamTotp: {
    ask: "إعادة ضبط المصادقة الثنائية لـ«{name}»؟",
    detail: "تنتهي جلساته، ويفعّلها من جديد عند دخوله التالي.",
    yes: "إعادة الضبط",
  },
  teamMember: {
    ask: "إزالة «{name}» من الطاقم؟",
    detail: "تنتهي جلساته فوراً.",
    yes: "إزالة العضو",
  },
  otherSessions: {
    ask: "إنهاء جلساتك على كلّ جهاز آخر؟",
    detail: "يبقى هذا الجهاز، وتدخل من غيره بكلمة المرور.",
    yes: "إنهاء الجلسات",
  },
  planArchive: {
    ask: "أرشفة {name}؟",
    detail: "لا يشترك بها أحد بعدها، ويبقى مشتركوها عليها.",
    yes: "أرشفة الباقة",
  },
  registrationReject: {
    ask: "رفض تسجيل «{name}»؟",
    detail: "اكتب السبب: يصل إلى التاجر بالبريد كما هو. يمكنك التراجع من قائمة المرفوضة.",
    yes: "رفض التسجيل",
  },
  reportedMessage: {
    ask: "حذف هذه الرسالة؟",
    detail: "تختفي من محادثة الزبون والمتجر.",
    yes: "حذف الرسالة",
  },
  helpSection: { ask: "حذف القسم «{name}»؟", yes: "حذف القسم" },
  helpArticle: { ask: "حذف السؤال «{name}»؟", yes: "حذف السؤال" },
  campaignHour: { ask: "حذف هذه الساعة من الحملة؟", yes: "حذف الساعة" },
  address: {
    ask: "حذف «{name}» من عناوينك؟",
    detail: "طلباتك السابقة تبقى كما هي.",
    yes: "حذف العنوان",
  },
  myReview: { ask: "سحب مراجعتك؟", detail: "يمكنك أن تكتب غيرها بعدها.", yes: "سحب المراجعة" },
  myPhoto: { ask: "حذف هذه الصورة؟", yes: "حذف الصورة" },
  returnRequest: { ask: "سحب طلب الإرجاع؟", yes: "سحب الطلب" },
  partnerLink: { ask: "فكّ ربط حسابك مع {name}؟", yes: "فكّ الربط" },
} satisfies Record<string, Question>;

export type AskFirst = keyof typeof questions;
export const arAskFirst: Record<AskFirst, Question> = questions;
