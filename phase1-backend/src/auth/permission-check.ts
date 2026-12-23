import { HttpError } from "./auth.errors.js";

/**
 * ق-417: what applies to ALL the merchant's stores is his, or his merchant-level manager's.
 * A store's own staff, whatever their role in it, change that store.
 */
export const actsForEveryStore = (actor: { kind: string; merchantLevel?: true }) =>
  actor.kind === "merchant" || actor.merchantLevel === true;

export function assertActsForEveryStore(actor: { kind: string; merchantLevel?: true }) {
  if (!actsForEveryStore(actor))
    throw new HttpError(
      403,
      "MERCHANT_WIDE_SETTING_DENIED",
      "هذا الإعداد يسري على كلّ متاجر التاجر، فيغيّره التاجر نفسه أو مديره العام."
    );
}

/** Whether a held permission set covers what a route asks: all of it, or any one of it. */
export function holdsPermissions<T>(held: Set<T>, wanted: readonly T[], mode: "every" | "some") {
  return mode === "every"
    ? wanted.every((code) => held.has(code))
    : wanted.some((code) => held.has(code));
}
