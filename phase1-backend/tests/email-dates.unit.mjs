/**
 * ق-347 — a date in a merchant's email is the date in Baghdad. A subscription due at 01:30 on the
 * 21st in Baghdad (22:30 UTC on the 20th) is due on the 21st; the emails used to print the UTC day
 * — the 20th — so the merchant was told a day that was not his.
 */
import assert from "node:assert/strict";

const { billingMessage } = await import("../src/notifications/billing-message.ts");
const { renderMessage } = await import("../src/notifications/outbox/render.ts");

const late = "2026-12-20T22:30:00.000Z"; // 01:30 on 21 December in Baghdad
const due = billingMessage(
  "subscription.past_due",
  { paidThrough: late, graceEndsAt: "2026-12-27T22:30:00.000Z" },
  false
);
assert.match(due.body, /2026-12-21/, "the due day is Baghdad's 21st");
assert.match(due.body, /2026-12-28/, "the grace ends on Baghdad's 28th");
assert.doesNotMatch(due.body, /2026-12-20/, "never the UTC day");

const trial = renderMessage({
  eventType: "trial.ending",
  recipientKind: "merchant",
  payload: { daysLeft: 3, endsAt: late, planName: "مجّانيّ" },
});
assert.match(trial.body, /2026-12-21/, "the trial's last day is Baghdad's");

console.log(JSON.stringify({ suite: "email-dates", ok: true }));
