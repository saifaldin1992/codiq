/**
 * Ideas study ك-4 — under the price while a scheduled sale runs: «ينتهي العرض خلال ٢ يوم ٣ ساعة».
 * It ticks every minute and disappears at the end; the price itself is the server's, so a
 * shopper who waits past it pays the list price — the cart re-prices (CART_PRICE_CHANGED).
 */
import { useEffect, useState } from "react";
import { Timer } from "lucide-react";
import { t } from "@/i18n";
import { Badge } from "@/components/ui/badge";

/** Days, hours and minutes until `endsAt` (never negative). */
function timeLeft(endsAt: string, now: number) {
  const minutes = Math.max(0, Math.floor((new Date(endsAt).getTime() - now) / 60_000));
  return {
    days: Math.floor(minutes / 1440),
    hours: Math.floor((minutes % 1440) / 60),
    minutes: minutes % 60,
  };
}

export function SaleCountdown({ endsAt }: { endsAt?: string | null }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!endsAt) return;
    const timer = window.setInterval(() => setNow(Date.now()), 60_000);
    return () => window.clearInterval(timer);
  }, [endsAt]);
  if (!endsAt || new Date(endsAt).getTime() <= now) return null;
  const { days, hours, minutes } = timeLeft(endsAt, now);
  const parts = [
    days ? t("sale.days", { count: days }) : null,
    days || hours ? t("sale.hours", { count: hours }) : null,
    days ? null : t("sale.minutes", { count: minutes }),
  ].filter(Boolean);
  return (
    <Badge data-testid="product-sale-countdown" tone="danger" size="lg" className="mt-2">
      <Timer className="h-3.5 w-3.5" aria-hidden="true" />
      {t("sale.countdown")} {parts.join(" ")}
    </Badge>
  );
}
