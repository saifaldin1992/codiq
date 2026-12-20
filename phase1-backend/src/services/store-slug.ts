/**
 * ق-346 — the one shape of a store link: 3 to 50 lower-case English letters, digits and inner
 * hyphens. Sign-up and «add a store» both use it (the client mirrors it in stores-manager).
 */
export const STORE_SLUG_PATTERN = /^[a-z0-9][a-z0-9-]{1,48}[a-z0-9]$/;
export const STORE_SLUG_MESSAGE =
  "رابط المتجر من 3 إلى 50 حرفاً: أحرف إنجليزية صغيرة وأرقام وشرطات في الوسط فقط.";
