/** ق-561 — the first merchants' offer on the owner's desk: its seats, and where each stands. */
import { BadgePercent } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Notice } from "@/components/ui/notice";
import { accountText as say } from "@/lib/account";
import { day, iqd, num } from "@/lib/locale";
import type { FirstOfferView } from "@shared/plans/first-offer";
import { planTitle } from "@shared/plans/plan-name";

/** GET /platform/first-offer */
export type OfferSeats = {
  planName: string;
  monthlyPriceIqd: number;
  thenIqd: number;
  seats: number;
  taken: number;
  seatsLeft: number;
};

export function FirstOfferLine({ offer }: { offer: OfferSeats | null }) {
  if (!offer) return null;
  return (
    <Notice tone="success" icon={BadgePercent} testId="first-offer-seats">
      <span className="block font-bold">
        {say("offerSeats", {
          count: num(offer.seats),
          taken: num(offer.taken),
          left: num(offer.seatsLeft),
        })}
      </span>
      <span className="mt-0.5 block leading-6">
        {say("offerRule", {
          plan: planTitle(offer.planName),
          price: iqd(offer.monthlyPriceIqd),
          after: iqd(offer.thenIqd),
        })}
      </span>
    </Notice>
  );
}

export function OfferBadge({ offer }: { offer?: FirstOfferView | null }) {
  if (!offer) return null;
  const said = { date: day(offer.until), price: iqd(offer.monthlyPriceIqd) };
  return (
    <Badge tone="success" data-testid="subscription-offer-badge">
      {say(offer.state === "held" ? "offerHeld" : "offerOpen", said)}
    </Badge>
  );
}
