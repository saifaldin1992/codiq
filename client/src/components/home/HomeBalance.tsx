/** ق-408 — the merchant's account on his home: what he owes Codiq, or what it holds for him. */
import { Wallet } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { t } from "@/i18n";
import { formatIqd } from "@/lib/price-label";

export type HomeWallet = {
  dueToCodiqIqd: number;
  dueToMerchantIqd: number;
  /** The part of what he owes that is the plan's. */
  subscriptionDueIqd: number;
};

const amount = (value: number) => t("finance.amount", { amount: formatIqd.format(value) });
const owesHim = (wallet: HomeWallet) => wallet.dueToCodiqIqd === 0 && wallet.dueToMerchantIqd > 0;
const headline = (wallet: HomeWallet) =>
  owesHim(wallet)
    ? { label: t("homeBalance.owesYou"), value: amount(wallet.dueToMerchantIqd) }
    : { label: t("homeBalance.youOwe"), value: amount(wallet.dueToCodiqIqd) };

export function HomeBalanceStrip({ wallet }: { wallet: HomeWallet }) {
  const { label, value } = headline(wallet);
  return (
    <div>
      <p className="text-[11px] font-bold text-codiq-text-muted">{label}</p>
      <p className="text-lg font-black tabular-nums text-codiq-text">{value}</p>
    </div>
  );
}

export function HomeBalanceCard({ wallet, onOpen }: { wallet: HomeWallet; onOpen: () => void }) {
  const { label, value } = headline(wallet);
  return (
    <Card as="section" data-testid="home-balance">
      <p className="flex items-center gap-2 text-xs font-bold text-codiq-text-secondary">
        <Wallet className="h-4 w-4 text-codiq-accent" />
        {label}
      </p>
      <p className="mt-2 text-2xl font-black tabular-nums text-codiq-text">{value}</p>
      <p className="mt-1 text-[11px] text-codiq-text-muted">
        {wallet.subscriptionDueIqd > 0
          ? t("homeBalance.withPlan", { amount: formatIqd.format(wallet.subscriptionDueIqd) })
          : t("homeBalance.hint")}
      </p>
      <Button type="button" variant="outline" size="sm" className="mt-3 w-full" onClick={onOpen}>
        {t("homeBalance.open")}
      </Button>
    </Card>
  );
}
