/**
 * ق-128 — the plan the free month grants. ق-558: `growth` is «باقة 45», the plan the platform
 * recommends, with the free month's own number of message codes.
 */
export const TRIAL_PLAN_CODE = "growth";
/** ق-128, ق-558: the free month, and the week after it that keeps its features. */
export const TRIAL_DAYS = 30;
export const TRIAL_GRACE_DAYS = 7;
const DAY_MS = 86_400_000;

/** A free month's subscription ends when its features do: a week after the month's own last day. */
export const trialEnds = (start: Date) =>
  new Date(start.valueOf() + (TRIAL_DAYS + TRIAL_GRACE_DAYS) * DAY_MS);
/** The free month's own last day, from the day its features stop. */
export const trialMonthEnds = (endsAt: Date) =>
  new Date(endsAt.valueOf() - TRIAL_GRACE_DAYS * DAY_MS);
