/**
 * ق-346 — the one shape of a store link: 3 to 50 lower-case English letters, digits and inner
 * hyphens. The server refuses anything else (phase1-backend/src/services/store-slug.ts); the
 * sign-up page and «add a store» check it before sending. Written once since ق-364 — before,
 * the sign-up page and the stores manager each held their own copy.
 */
export const STORE_SLUG_PATTERN = /^[a-z0-9][a-z0-9-]{1,48}[a-z0-9]$/;
