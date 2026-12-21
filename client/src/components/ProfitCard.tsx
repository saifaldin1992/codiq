/**
 * Ideas study ج-2 — the goods profit for the report's window: completed orders' goods minus what
 * they cost, online and at the counter apart. It loads on its own: a member who may not see
 * costs is refused by the server, and the card is simply not there for him.
 */
import { useEffect, useState } from "react";
import { Coins } from "lucide-react";
import { t } from "@/i18n";
import { dashboardApi } from "@/lib/dashboard-api";
import { numberFormat as number } from "@/lib/locale";

type Channel = {
  goodsIqd: number;
  costedGoodsIqd: number;
  uncostedGoodsIqd: number;
  costIqd: number;
  profitIqd: number;
};
type Profit = { online: Channel; pos: Channel };

function ChannelLine({ label, channel }: { label: string; channel: Channel }) {
  return (
    <div className="space-y-1">
      <p className="text-xs font-bold text-codiq-text-secondary">{label}</p>
      <p className="text-2xl font-bold tracking-[-0.02em] text-codiq-text">
        {t("cost.profit.amount", { amount: number.format(channel.profitIqd) })}
      </p>
      <p className="text-[11px] leading-5 text-codiq-text-muted">
        {channel.uncostedGoodsIqd > 0
          ? t("cost.profit.uncosted", { amount: number.format(channel.uncostedGoodsIqd) })
          : t("cost.profit.allCosted")}
      </p>
    </div>
  );
}

export function ProfitCard({ storeSlug, range }: { storeSlug: string; range: string }) {
  const [profit, setProfit] = useState<Profit | null>(null);
  useEffect(() => {
    const store = encodeURIComponent(storeSlug);
    dashboardApi<{ profit: Profit }>(
      `/api/merchant/stores/${store}/marketing/analytics/profit?${range}`
    )
      .then((data) => setProfit(data.profit))
      .catch(() => setProfit(null));
  }, [storeSlug, range]);
  if (!profit) return null;
  const hasPos = profit.pos.goodsIqd > 0;
  return (
    <div
      data-testid="analytics-profit"
      className="rounded-[22px] border border-codiq-border bg-codiq-surface p-5 shadow-sm"
    >
      <div className="mb-3 flex items-center justify-between">
        <p className="text-sm font-bold text-codiq-text">{t("cost.profit.title")}</p>
        <div className="grid h-9 w-9 place-items-center rounded-xl bg-codiq-accent-soft text-codiq-accent-on-soft">
          <Coins className="h-4.5 w-4.5" strokeWidth={1.9} />
        </div>
      </div>
      <div className={`grid gap-4 ${hasPos ? "sm:grid-cols-2" : ""}`}>
        <ChannelLine label={t("cost.profit.online")} channel={profit.online} />
        {hasPos ? <ChannelLine label={t("cost.profit.pos")} channel={profit.pos} /> : null}
      </div>
      <p className="mt-3 text-[11px] leading-5 text-codiq-text-muted">{t("cost.profit.hint")}</p>
    </div>
  );
}
