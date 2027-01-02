/**
 * ق-364 — the plan's switches (ق-342), written once for the server that opens them
 * (phase1-backend/src/services/entitlement/plans.ts) and the screens that grey out what is shut
 * (client/src/lib/plan-switches.ts).
 */
export const PLAN_SWITCH_CODES = [
  "custom_domain",
  "custom_roles",
  "bundles",
  // ق-539: Meta and TikTok, from the first paid plan; Snap and Google stay in "integrations".
  "social_pixels",
  "integrations",
  // ق-342: the developer surface — opened by the plans that say so, like the four above.
  "api_keys",
  "webhooks",
  // ق-365: «موثوقيّة الزبون» — the platform-wide delivery record of a phone.
  "customer_reliability",
  // ق-558: what a paid plan opens. A store's look beyond its logo and its colour; the reminder of a
  // cart left behind; card payment; the messages that go by themselves; the assistant's model.
  "themes",
  "abandoned_cart",
  "card_payment",
  "auto_whatsapp",
  "smart_assistant",
] as const;
export type PlanSwitchCode = (typeof PLAN_SWITCH_CODES)[number];

/**
 * ق-365 — the switches a plan opens only by SAYING 1. The others are open on terms that never
 * mention them (a merchant keeps what he subscribed with); these show what other stores saw,
 * and a version published before they existed must not open them by saying nothing.
 */
export const OPT_IN_SWITCHES: readonly PlanSwitchCode[] = ["customer_reliability"];

/** ق-539 — a switch cut out of another: terms from before it say with the old one. */
export const CUT_FROM: Partial<Record<PlanSwitchCode, PlanSwitchCode>> = {
  social_pixels: "integrations",
};

/**
 * What works for no merchant yet is not written on the prices, nor in a mail about a plan (ق-399):
 * ق-365 waits for the lawyer, and the rest for a company or the owner's word. A feature leaves this
 * list on the day it opens.
 */
export const NOT_SOLD_YET: readonly PlanSwitchCode[] = [
  "customer_reliability",
  "card_payment",
  "auto_whatsapp",
  "smart_assistant",
];
