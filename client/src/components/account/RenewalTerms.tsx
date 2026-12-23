/**
 * ق-415 — what the merchant's next payment costs and, where the price or the limits will be others,
 * from which day. The mail that told him says the same numbers.
 */
import { CalendarClock } from "lucide-react";
import { accountText as say, iqd } from "@/lib/account";
import { dayFormat, numberFormat } from "@/lib/locale";

type TermsChange = { label: string; unit: "count" | "bps" | "switch"; from: number; to: number };
export type Renewal = {
  dueAt: string;
  monthlyPriceIqd: number;
  coming: {
    /** Null: with the payment itself — the week of grace has passed. */
    from: string | null;
    /** Already paid for: it begins on its day with nothing more to pay. */
    paid: boolean;
    monthlyPriceIqd: number;
    changes: TermsChange[];
  } | null;
};

const VALUE: Record<TermsChange["unit"], (value: number) => string> = {
  count: (value) => numberFormat.format(value),
  bps: (value) => `${numberFormat.format(value / 100)}%`,
  switch: (value) => say(value ? "termsOpen" : "termsShut"),
};
const day = (value: string) => dayFormat.format(new Date(value));

export function RenewalTerms({ renewal, priceNow }: { renewal: Renewal; priceNow: number }) {
  const { coming, dueAt, monthlyPriceIqd } = renewal;
  return (
    <div
      className="mb-6 rounded-2xl border border-codiq-border bg-codiq-surface-sunken px-5 py-4 text-sm text-codiq-text-secondary"
      data-testid="subscription-renewal"
    >
      <p className="flex items-center gap-2 font-bold text-codiq-text">
        <CalendarClock className="h-4 w-4 shrink-0 text-codiq-accent" aria-hidden="true" />
        {say("nextPayment", { date: day(dueAt), price: iqd(monthlyPriceIqd) })}
      </p>
      {coming ? (
        <div data-testid="subscription-coming-terms">
          <p className="mt-1">
            {coming.from
              ? say(coming.paid ? "comingPaid" : "coming", { date: day(coming.from) })
              : say("comingWithPayment")}
          </p>
          <ul className="mt-1 list-disc ps-5">
            {coming.monthlyPriceIqd === priceNow ? null : (
              <li>{say("termsPrice", { to: iqd(coming.monthlyPriceIqd), from: iqd(priceNow) })}</li>
            )}
            {coming.changes.map(({ label, unit, from, to }) => (
              <li key={label}>
                {say("termsChange", { label, to: VALUE[unit](to), from: VALUE[unit](from) })}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}
