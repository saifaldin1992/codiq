/**
 * PC-1 — the platform's public contact details before the owner sets them: empty (ق-253: the
 * previous deployment's address and number are not this platform's). The server answers with
 * them (phase1-backend/src/services/platform-contact.service.ts); the landing page paints them
 * compiled in (client/src/lib/platform-contact.ts) before its fetch resolves. One definition
 * since ق-364.
 */
export const PLATFORM_CONTACT_DEFAULTS = {
  email: "",
  phone: "",
} as const;
