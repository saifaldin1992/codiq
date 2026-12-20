/**
 * ق-364 — the platform staff permission codes, written once for the server that enforces them
 * (phase1-backend/src/auth/platform-permissions.ts) and the screens that name and gate them
 * (client/src/config/platform-permission-labels.ts). Until ق-364 the client held its own union.
 */
export const PLATFORM_PERMISSION_CODES = [
  "overview.view",
  "registrations.approve",
  "merchants.manage",
  "plans.manage",
  "finance.view",
  "finance.settle",
  "orders.oversee",
  "brand.manage",
  "audit.view",
  // ق-249 (المرحلة 29): what the platform offers and how it is rolled out …
  "services.manage",
  // … and the operational hand: what is switched off, where, and why.
  "availability.manage",
  // Messaging ر-ب: talking to stores and announcing to merchants …
  "merchants.message",
  // … and the moderator's desk: reports on messages, conversations escalated to support.
  "messages.moderate",
] as const;

export type PlatformPermissionCode = (typeof PLATFORM_PERMISSION_CODES)[number];
