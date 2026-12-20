/**
 * ق-364 — the plan's switches (ق-342), written once for the server that opens them
 * (phase1-backend/src/services/entitlement/plans.ts) and the screens that grey out what is shut
 * (client/src/lib/plan-switches.ts).
 */
export const PLAN_SWITCH_CODES = [
  "custom_domain",
  "custom_roles",
  "bundles",
  "integrations",
  // ق-342: the developer surface — opened by the plans that say so, like the four above.
  "api_keys",
  "webhooks",
] as const;
export type PlanSwitchCode = (typeof PLAN_SWITCH_CODES)[number];
