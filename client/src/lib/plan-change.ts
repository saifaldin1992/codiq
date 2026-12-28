/**
 * ق-410 — a change of plan is read before it is made. The server says what it does to the days the
 * merchant paid for; the owner confirms exactly that, for exactly that subscription.
 */
import { askConfirm } from "@/components/ui/confirm-dialog";
import { accountText as say, type FirstPayment, paidAtOf } from "@/lib/account";
import { dashboardApi } from "@/lib/dashboard-api";
import { dayFormat, numberFormat } from "@/lib/locale";
import { FIRST_OFFER } from "@shared/plans/first-offer";
import { planTitle } from "@shared/plans/plan-name";

type Preview = {
  subscriptionId: string | null;
  from: { name: string } | null;
  to: { name: string; monthlyPriceIqd: number };
  remainingDays: number;
  convertedDays: number;
  lostDays: number;
  trialEndsAt: string | null;
  paidThrough: string | null;
  state: "current" | "past_due" | "suspended";
  amountIqd: number;
};

function outcomeLines(preview: Preview) {
  const { from, to, state, paidThrough } = preview;
  const lines: string[] = [];
  if (preview.trialEndsAt) lines.push(say("changeTrial", { date: day(preview.trialEndsAt) }));
  if (preview.remainingDays > 0 && from)
    lines.push(
      say(preview.lostDays > 0 ? "changeLost" : "changeConverted", {
        remaining: numberFormat.format(preview.remainingDays),
        converted: numberFormat.format(preview.convertedDays),
        from: from.name,
        plan: to.name,
      })
    );
  if (preview.amountIqd > 0)
    lines.push(
      say(preview.amountIqd < to.monthlyPriceIqd ? "changePaidOffer" : "changePaid", {
        amount: numberFormat.format(preview.amountIqd),
        count: numberFormat.format(FIRST_OFFER.seats),
      })
    );
  const date = paidThrough ? day(paidThrough) : "";
  if (!paidThrough) lines.push(say("changeFree"));
  else if (state === "current") lines.push(say("changeUntil", { date }));
  else if (isToday(paidThrough)) lines.push(say("changeDue"));
  else lines.push(say("changeStillLate", { date }));
  return lines.join("\n");
}

const day = (iso: string) => dayFormat.format(new Date(iso));
const isToday = (iso: string) => Date.now() - new Date(iso).valueOf() < 86_400_000;

/** The answer the change is sent with, or null when the owner said no. */
export async function confirmPlanChange(input: {
  merchantId: string;
  merchantName: string;
  planCode: string;
  /** How the first month was paid, and when; null when it was not. */
  paid: FirstPayment | null;
}) {
  const paidAt = input.paid ? paidAtOf(input.paid.day) : undefined;
  const query = new URLSearchParams({
    planCode: input.planCode,
    paymentReceived: String(input.paid !== null),
    ...(paidAt ? { paidAt } : {}),
  });
  const { preview } = await dashboardApi<{ preview: Preview }>(
    `/api/platform/merchants/${input.merchantId}/subscription/change-preview?${query}`
  );
  const lost = preview.lostDays > 0;
  const agreed = await askConfirm(
    say("changeAsk", { merchant: input.merchantName, plan: planTitle(preview.to.name) }),
    { detail: outcomeLines(preview), confirmLabel: say("changeButton"), destructive: lost }
  );
  if (!agreed) return null;
  return {
    paymentReceived: input.paid !== null,
    ...(input.paid ? { paymentMethod: input.paid.method, paidAt } : {}),
    expectedSubscriptionId: preview.subscriptionId,
    ...(lost ? { acceptLostDays: true } : {}),
  };
}
