/**
 * Ideas study ج-4, ق-413 — «المبالغ المطلوبة» on the merchant's home: all the cash his couriers
 * hold for him now, the same number «نقد التوصيل» opens with. Silent when the capability is off or
 * nothing is owed.
 */
import { useLocation } from "wouter";
import { HandCoins } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { PanelNotRead } from "@/components/ui/not-read";
import { usePanelRead } from "@/hooks/usePanelRead";
import { formatIqd } from "@/lib/price-label";
import { t } from "@/i18n";

export function CodOutstandingCard({ storeSlug, href }: { storeSlug?: string; href: string }) {
  return storeSlug ? <HeldCash storeSlug={storeSlug} href={href} /> : null;
}

function HeldCash({ storeSlug, href }: { storeSlug: string; href: string }) {
  const [, navigate] = useLocation();
  const read = usePanelRead<number>(
    `/api/merchant/stores/${encodeURIComponent(storeSlug)}/orders/cod-reconciliation`,
    "heldNowIqd"
  );
  if (read.unread && read.code === "CAPABILITY_UNAVAILABLE") return null;
  if (read.unread)
    return <PanelNotRead of={t("codOutstanding.title")} why={read.unread} onRetry={read.reload} />;
  const heldIqd = read.view ?? 0;
  if (heldIqd <= 0) return null;
  return (
    <Card as="section" data-testid="home-cod-outstanding">
      <p className="flex items-center gap-2 text-xs font-bold text-codiq-text-secondary">
        <HandCoins className="h-4 w-4 text-codiq-accent" />
        {t("codOutstanding.title")}
      </p>
      <p className="mt-2 font-display text-2xl font-extrabold tabular-nums text-codiq-text">
        {formatIqd.format(heldIqd)} {t("codOutstanding.currency")}
      </p>
      <p className="mt-1 text-[11px] text-codiq-text-muted">{t("codOutstanding.hint")}</p>
      <Button
        type="button"
        variant="outline"
        size="sm"
        className="mt-3 w-full"
        onClick={() => navigate(href)}
      >
        {t("codOutstanding.open")}
      </Button>
    </Card>
  );
}
