/** ق-501 — what the sign-up form asks of each box, and which box a refusal belongs to. */
import { PASSWORD_MIN_LENGTH } from "@shared/auth/password-rules";
import { STORE_SLUG_PATTERN } from "@shared/stores/slug";
import { t } from "@/i18n";
import { DashboardApiError } from "@/lib/dashboard-api";
import { assessPassword } from "@/lib/password-strength";
import { toAsciiDigits } from "@shared/text/digits";

export const FIELDS = [
  "storeName",
  "storeSlug",
  "ownerName",
  "phone",
  "email",
  "password",
] as const;
export type Field = (typeof FIELDS)[number];
export type Values = Record<Field, string>;
export type Problems = Partial<Record<Field, string>>;

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const IRAQI_MOBILE = /^(07|\+9647|009647)\d{9}$/;

/** The number as it is sent: the digits of any keyboard, and no spaces between them. */
export const plainPhone = (typed: string) => toAsciiDigits(typed).replace(/[\s().-]/g, "");

function phoneProblem(typed: string) {
  const phone = plainPhone(typed);
  if (IRAQI_MOBILE.test(phone)) return undefined;
  return /^07\d{0,8}$/.test(phone) ? t("signup.need.phoneShort") : t("signup.need.phone");
}

function passwordProblem(typed: string) {
  if (typed.length < PASSWORD_MIN_LENGTH) return t("signup.need.password");
  return assessPassword(typed).reason ?? undefined;
}

/** What is wrong before anything is sent; `linkTaken` is the server's answer as he typed. */
export function problemsIn(values: Values, linkTaken: boolean): Problems {
  const found: Problems = {
    storeName: values.storeName.trim().length < 2 ? t("signup.need.storeName") : undefined,
    storeSlug: !STORE_SLUG_PATTERN.test(values.storeSlug)
      ? t("signup.need.storeSlug")
      : linkTaken
        ? t("signup.slug.taken")
        : undefined,
    ownerName: values.ownerName.trim().length < 2 ? t("signup.need.ownerName") : undefined,
    phone: phoneProblem(values.phone),
    email: EMAIL.test(values.email.trim()) ? undefined : t("signup.need.email"),
    password: passwordProblem(values.password),
  };
  return Object.fromEntries(Object.entries(found).filter(([, words]) => words));
}

const OF_CODE: Record<string, Field> = {
  INVALID_STORE_NAME: "storeName",
  INVALID_STORE_SLUG: "storeSlug",
  RESERVED_STORE_SLUG: "storeSlug",
  DUPLICATE_STORE_SLUG: "storeSlug",
  INVALID_OWNER_NAME: "ownerName",
  INVALID_MERCHANT_PHONE: "phone",
  DUPLICATE_MERCHANT_PHONE: "phone",
  INVALID_EMAIL: "email",
  EMAIL_RESERVED_FOR_PLATFORM_OWNER: "email",
  DUPLICATE_IDENTITY: "email",
  WEAK_PASSWORD: "password",
  COMMON_PASSWORD: "password",
};
const SAID_HERE: Record<string, () => string> = {
  DUPLICATE_STORE_SLUG: () => t("signup.slug.taken"),
  DUPLICATE_MERCHANT_PHONE: () => t("signup.taken.phone"),
  DUPLICATE_IDENTITY: () => t("signup.taken.email"),
};

/** The server's refusal under the box it speaks of; null when it is about none of them. */
export function problemsFrom(error: unknown): Problems | null {
  if (!(error instanceof DashboardApiError)) return null;
  const field = OF_CODE[error.code];
  return field ? { [field]: SAID_HERE[error.code]?.() ?? error.message } : null;
}

/** «خانتان تحتاجان تصحيحاً» */
export function countWords(problems: Problems): string {
  const count = Object.keys(problems).length;
  if (count === 0) return "";
  if (count === 1) return t("signup.wrong.one");
  return count === 2 ? t("signup.wrong.two") : t("signup.wrong.few", { count });
}
