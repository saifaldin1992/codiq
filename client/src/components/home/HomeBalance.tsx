/** ق-408, ق-414 — the merchant's account on his home: what he owes Codiq, or what is his. */
import { Wallet } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { t } from "@/i18n";
import type { AccountNow } from "@/lib/account";
export type { AccountNow };
import { formatIqd } from "@/lib/price-label";

const amount = (value: number) => t("finance.amount", { amount: formatIqd.format(value) });
const owesHim = (wallet: AccountNow) => wallet.dueToMerchantIqd > 0;
const headline = (wallet: AccountNow) =>
  owesHim(wallet)
    ? { label: t("homeBalance.owesYou"), value: amount(wallet.dueToMerchantIqd) }
    : { label: t("homeBalance.youOwe"), value: amount(wallet.dueToCodiqIqd) };

/** How the plan came into the number, when any of it is due. */
function planNote(wallet: AccountNow) {
  if (wallet.subscriptionDueIqd === 0) return t("homeBalance.hint");
  const values = { amount: formatIqd.format(wallet.subscriptionDueIqd) };
  if (owesHim(wallet)) return t("homeBalance.afterPlan", values);
  return t(wallet.balanceIqd > 0 ? "homeBalance.planLessYours" : "homeBalance.withPlan", values);
}

export function HomeBalanceStrip({ wallet }: { wallet: AccountNow }) {
  const { label, value } = headline(wallet);
  return (
    <div>
      <p className="text-[11px] font-bold text-codiq-text-muted">{label}</p>
      <p className="text-lg font-black tabular-nums text-codiq-text">{value}</p>
    </div>
  );
}

export function HomeBalanceCard({ wallet, onOpen }: { wallet: AccountNow; onOpen: () => void }) {
  const { label, value } = headline(wallet);
  return (
    <Card as="section" data-testid="home-balance">
      <p className="flex items-center gap-2 text-xs font-bold text-codiq-text-secondary">
        <Wallet className="h-4 w-4 text-codiq-accent" />
        {label}
      </p>
      <p className="mt-2 text-2xl font-black tabular-nums text-codiq-text">{value}</p>
      <p className="mt-1 text-[11px] text-codiq-text-muted">{planNote(wallet)}</p>
      <Button type="button" variant="outline" size="sm" className="mt-3 w-full" onClick={onOpen}>
        {t("homeBalance.open")}
      </Button>
    </Card>
  );
}
