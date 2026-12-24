/**
 * ق-458 — what a person reads when a value does not fit, in one place: a sentence for each way zod
 * can refuse, after the name of its box (`box-names.ts`). A rule that wants to say something of its
 * own writes it beside itself, and that is what is said.
 *
 * `pnpm server:words` refuses a value in every one of these ways and reads the answer.
 */
import type { z } from "zod";
import { boxName } from "./box-names.js";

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
  uuid: "الرقم أو الرابط غير صحيح.",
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
      if (issue.inclusive === false) return `يجب أن يكون أكبر من ${issue.minimum}.`;
      return `${SHORT[issue.origin] ?? "أقلّ من المسموح. الحدّ الأدنى"}: ${issue.minimum}.`;
    case "too_big":
      if (issue.inclusive === false) return `يجب أن يكون أقلّ من ${issue.maximum}.`;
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
  const box = boxName(issue.path);
  return box ? `${box}: ${reasonOf(issue)}` : reasonOf(issue);
}
