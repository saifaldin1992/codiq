/**
 * ق-408, ق-414 — the merchant's account on his home: what he owes Codiq, or what is his. Once on
 * the page, beside the store's name, with the way to its details (ق-451).
 */
import { Button } from "@/components/ui/button";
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

export function HomeBalance({ wallet, onOpen }: { wallet: AccountNow; onOpen: () => void }) {
  const { label, value } = headline(wallet);
  return (
    <div data-testid="home-balance" className="max-sm:w-full">
      <p className="text-[11px] font-bold text-codiq-text-muted">{label}</p>
      <div className="flex flex-wrap items-baseline gap-x-3 max-sm:justify-between">
        <p className="font-display text-2xl font-extrabold tabular-nums text-codiq-text sm:text-xl">
          {value}
        </p>
        <Button type="button" variant="text" onClick={onOpen}>
          {t("homeBalance.open")}
        </Button>
      </div>
      <p className="max-w-xs text-[11px] leading-5 text-codiq-text-muted">{planNote(wallet)}</p>
    </div>
  );
}
