/**
 * ق-458 — what a person reads when a value does not fit, in one place: a sentence for each way zod
 * can refuse, and the names of the boxes people fill in. A rule that wants to say something of its
 * own writes it beside itself, and that is what is said.
 *
 * `pnpm server:words` refuses a value in every one of these ways and reads the answer.
 */
import type { z } from "zod";

/** The boxes people fill in, by the last word of their path. One that is not here is not named. */
const BOXES: Readonly<Record<string, string>> = {
  address: "العنوان",
  addressLine: "العنوان",
  altPhone: "الرقم الثاني",
  amountIqd: "المبلغ",
  amountOffIqd: "مبلغ الخصم",
  birthDate: "تاريخ الميلاد",
  body: "النص",
  brand: "الماركة",
  businessName: "اسم النشاط",
  city: "المدينة",
  code: "الرمز",
  comment: "التعليق",
  compareAtPriceIqd: "السعر قبل الخصم",
  couponCode: "رمز الخصم",
  courierName: "شركة التوصيل",
  currentPassword: "كلمة المرور الحالية",
  customerName: "اسم الزبون",
  deliveryFeeIqd: "أجرة التوصيل",
  description: "الوصف",
  discountIqd: "الخصم",
  displayName: "الاسم",
  district: "القضاء",
  documentNumber: "رقم الوثيقة",
  email: "البريد الإلكتروني",
  endsAt: "وقت النهاية",
  firstStoreName: "اسم المتجر",
  fullAddress: "العنوان الكامل",
  fullName: "الاسم الكامل",
  governorate: "المحافظة",
  holderName: "اسم صاحب الحساب",
  items: "المنتجات",
  label: "الاسم",
  line1: "العنوان",
  lowStockThreshold: "حدّ التنبيه",
  maxPerOrder: "أكثر كمّيّة بالطلب",
  message: "الرسالة",
  minSubtotalIqd: "أقلّ مبلغ للطلب",
  monthlyPriceIqd: "السعر الشهري",
  name: "الاسم",
  newPassword: "كلمة المرور الجديدة",
  note: "الملاحظة",
  ownerName: "اسم صاحب المتجر",
  password: "كلمة المرور",
  percent: "النسبة",
  percentOff: "نسبة الخصم",
  phone: "رقم الهاتف",
  priceIqd: "السعر",
  quantity: "الكمّيّة",
  question: "السؤال",
  rating: "التقييم",
  reason: "السبب",
  recipientName: "اسم المستلم",
  reference: "رقم الدفعة",
  sku: "رمز المنتج",
  slug: "الرابط",
  startsAt: "وقت البداية",
  stockQuantity: "الكمّيّة المتوفّرة",
  storeName: "اسم المتجر",
  subject: "الموضوع",
  subtitle: "السطر الثاني",
  supportEmail: "بريد الدعم",
  supportPhone: "هاتف الدعم",
  title: "الاسم",
  totpCode: "رمز التحقّق",
  trackingNumber: "رقم التتبّع",
  url: "الرابط",
  whatsapp: "رقم واتساب",
};

const REQUIRED = "هذه الخانة مطلوبة.";
const NOT_RIGHT = "القيمة غير صحيحة.";
const NOT_COMPLETE = "البيانات ناقصة أو بشكل غير صحيح.";

const KINDS: Readonly<Record<string, string>> = {
  string: "اكتب نصّاً.",
  number: "اكتب رقماً.",
  int: "اكتب رقماً صحيحاً بلا كسور.",
  boolean: "اختر نعم أو لا.",
  date: "اكتب تاريخاً صحيحاً.",
};

const DAY = "التاريخ أو الوقت غير صحيح.";
const FORMATS: Readonly<Record<string, string>> = {
  email: "البريد الإلكتروني غير صحيح.",
  url: "الرابط غير صحيح.",
  uuid: "المعرّف غير صحيح.",
  datetime: DAY,
  date: DAY,
  time: DAY,
};

const SHORT: Readonly<Record<string, string>> = {
  string: "أقصر من المطلوب. أقلّ عدد حروف",
  array: "العدد أقلّ من المطلوب. الحدّ الأدنى",
};
const LONG: Readonly<Record<string, string>> = {
  string: "أطول من المسموح. أكثر عدد حروف",
  array: "العدد أكثر من المسموح. الحدّ الأعلى",
};

const isEmpty = (value: unknown) => value === undefined || value === null || value === "";

function reasonOf(issue: z.core.$ZodRawIssue): string {
  switch (issue.code) {
    case "invalid_type":
      if (isEmpty(issue.input)) return REQUIRED;
      return KINDS[issue.expected] ?? NOT_COMPLETE;
    case "too_small":
      if (issue.input === "") return REQUIRED;
      return `${SHORT[issue.origin] ?? "أقلّ من المسموح. الحدّ الأدنى"}: ${issue.minimum}.`;
    case "too_big":
      return `${LONG[issue.origin] ?? "أكثر من المسموح. الحدّ الأعلى"}: ${issue.maximum}.`;
    case "invalid_format":
      return FORMATS[issue.format] ?? "الصيغة غير صحيحة.";
    case "not_multiple_of":
      return `اكتب رقماً من مضاعفات ${issue.divisor}.`;
    case "unrecognized_keys":
      return `خانة لا نعرفها: «${issue.keys.join("، ")}».`;
    case "invalid_value":
      return isEmpty(issue.input) ? REQUIRED : "اختر قيمة من القائمة.";
    default:
      return isEmpty(issue.input) ? REQUIRED : NOT_RIGHT;
  }
}

/** The sentence of a rule that has none of its own: «رقم الهاتف: هذه الخانة مطلوبة.». */
export function sentenceFor(issue: z.core.$ZodRawIssue): string {
  const box = BOXES[String(issue.path?.at(-1))];
  return box ? `${box}: ${reasonOf(issue)}` : reasonOf(issue);
}
