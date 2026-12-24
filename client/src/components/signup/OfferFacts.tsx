import { Check } from "lucide-react";
import type { OfferFact } from "@/lib/offer";
import { cn } from "@/lib/utils";

const MARK = {
  card: "bg-codiq-success text-codiq-on-fill",
  brand: "bg-codiq-vivid text-codiq-on-vivid",
};

/** What he starts with, one green check for each: in a card, or on the blue side of the page. */
export function OfferFacts({ facts, on }: { facts: OfferFact[]; on: keyof typeof MARK }) {
  return (
    <ul className="space-y-3 text-start" data-testid={`offer-facts-${on}`}>
      {facts.map((fact) => (
        <li key={fact.key} className="flex items-start gap-2.5 text-sm leading-6">
          <span
            className={cn("mt-1 grid h-4 w-4 shrink-0 place-items-center rounded-full", MARK[on])}
          >
            <Check className="h-3 w-3" strokeWidth={3} aria-hidden="true" />
          </span>
          <span className="min-w-0">
            {fact.lead ? <strong className="font-bold">{fact.lead} </strong> : null}
            {fact.rest}
          </span>
        </li>
      ))}
    </ul>
  );
}
