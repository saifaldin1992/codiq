/**
 * Ideas study ع-14 — the three optional answers the landing form sends with a registration.
 * Each left out (or null) stays unanswered; one outside its list refuses the registration
 * (422) before anything is written.
 */
import { BUSINESS_TYPES } from "../../../shared/market/business-types.js";
import { MONTHLY_ORDER_BANDS, SALES_CHANNELS } from "../../../shared/merchant/signup-survey.js";
import { HttpError } from "../auth/auth.errors.js";

const refuse = (message: string) => new HttpError(422, "INVALID_INPUT", message);

function oneOf<T extends string>(list: readonly T[], value: unknown, message: string) {
  if (value === undefined || value === null || value === "") return null;
  if (typeof value !== "string" || !list.includes(value as T)) throw refuse(message);
  return value as T;
}

function channels(value: unknown): string[] {
  if (value === undefined || value === null) return [];
  if (!Array.isArray(value)) throw refuse("أين تبيع اليوم: قائمة من الخيارات المعروضة.");
  const picked = value.map((item) => oneOf(SALES_CHANNELS, item, "خيار بيع غير معروف."));
  return Array.from(new Set(picked.filter((item) => item !== null)));
}

export function signupSurvey(input: Record<string, unknown>) {
  return {
    businessType: oneOf(BUSINESS_TYPES, input.businessType, "نوع النشاط من القائمة فقط."),
    signupChannels: channels(input.salesChannels),
    signupMonthlyOrders: oneOf(MONTHLY_ORDER_BANDS, input.monthlyOrders, "حجم الطلبات غير معروف."),
  };
}
