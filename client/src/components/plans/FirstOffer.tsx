/**
 * ق-561 — the first merchants' offer as he reads it: while it is his to take, its price, the last
 * day to pay and the seats left; once he has it, his price and the day it ends.
 */
import { BadgePercent } from "lucide-react";
import { Notice } from "@/components/ui/notice";
import { t } from "@/i18n";
import { counted } from "@/lib/offer";
import { day, iqd, num } from "@/lib/locale";
import { FIRST_OFFER, type FirstOfferView } from "@shared/plans/first-offer";

const seatsText = (count: number) =>
  counted(count, {
    one: t("plans.seat.one"),
    two: t("plans.seat.two"),
    few: t("plans.seat.few"),
    many: t("plans.seat.many"),
  });

export function FirstOffer({ offer, plan }: { offer: FirstOfferView | null; plan: string }) {
  if (!offer) return null;
  const said = {
    plan,
    count: num(FIRST_OFFER.seats),
    price: iqd(offer.monthlyPriceIqd),
    after: iqd(offer.thenIqd),
    date: day(offer.until),
    seats: seatsText(offer.seatsLeft),
  };
  const held = offer.state === "held";
  return (
    <Notice tone="success" icon={BadgePercent} testId={`first-offer-${offer.state}`}>
      <span className="block font-bold">{t(held ? "plans.offer.held" : "plans.offer", said)}</span>
      {held ? null : <span className="mt-0.5 block leading-6">{t("plans.offer.how", said)}</span>}
    </Notice>
  );
}
