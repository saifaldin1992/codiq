/**
 * MD-5 «محفظتي» (ق-70, ق-408) — the number a merchant opens this page for: what he owes Codiq, or
 * what Codiq holds for him.
 *
 * The cash of his orders goes from the courier to him, so what he usually owes is the
 * subscription and the commission of the orders the market brought. Each part is its own line, and
 * they add up to the headline. The window of the commission is printed, never implied.
 */
import { useEffect, useState } from "react";
import { Link } from "wouter";
import { Wallet } from "lucide-react";
import { Notice } from "@/components/ui/notice";
import { LoadingLine } from "@/components/ui/loading-line";
import { accountText as say, failureText, iqd } from "@/lib/account";
import { dashboardApi } from "@/lib/dashboard-api";
import { dayFormat, numberFormat } from "@/lib/locale";

type WalletView = {
  period: { from: string | null };
  pending: { commissionIqd: number; platformDiscountIqd: number; heldIqd: number };
  subscription: {
    planName: string;
    monthlyPriceIqd: number;
    paidThrough: string | null;
    dueIqd: number;
  } | null;
  openingBalanceIqd: number;
  dueToCodiqIqd: number;
  dueToMerchantIqd: number;
};

const day = (value: string) => dayFormat.format(new Date(value));

/** Each part of the headline that is not zero; the subscription and the commission always. */
function walletParts({ subscription, pending, openingBalanceIqd, period }: WalletView) {
  const parts: { label: string; value: string }[] = [];
  if (subscription) {
    const { paidThrough, dueIqd, monthlyPriceIqd } = subscription;
    let value = say("subscriptionFree");
    if (dueIqd > 0) value = iqd(dueIqd);
    else if (paidThrough) value = say("subscriptionPaid", { date: day(paidThrough) });
    else if (monthlyPriceIqd > 0) value = iqd(0);
    parts.push({ label: say("subscription", { plan: subscription.planName }), value });
  }
  parts.push({ label: say("commission"), value: iqd(pending.commissionIqd) });
  if (openingBalanceIqd)
    parts.push({
      label: say("opening", { date: period.from ? day(period.from) : "" }),
      value: say(openingBalanceIqd < 0 ? "openingYouOwe" : "openingOwesYou", {
        amount: numberFormat.format(Math.abs(openingBalanceIqd)),
      }),
    });
  if (pending.heldIqd) parts.push({ label: say("held"), value: iqd(pending.heldIqd) });
  if (pending.platformDiscountIqd)
    parts.push({ label: say("coupons"), value: iqd(pending.platformDiscountIqd) });
  return parts;
}

function Headline({ label, amount, testId }: { label: string; amount: number; testId: string }) {
  return (
    <div data-testid={testId}>
      <p className="text-[13px] font-semibold text-white/85">{label}</p>
      <p className="mt-0.5 text-3xl font-black tabular-nums sm:text-4xl">{iqd(amount)}</p>
    </div>
  );
}

export function MerchantWalletCard({ storeSlug }: { storeSlug?: string }) {
  const [wallet, setWallet] = useState<WalletView | null>(null);
  const [failure, setFailure] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    dashboardApi<{ wallet: WalletView }>("/api/merchant/finance/wallet", {}, say("loadFailed"))
      .then((body) => alive && setWallet(body.wallet))
      .catch((error) => alive && setFailure(failureText(error)));
    return () => {
      alive = false;
    };
  }, []);

  if (failure) return <Notice tone="danger">{failure}</Notice>;
  if (!wallet) return <LoadingLine />;

  const { dueToCodiqIqd, dueToMerchantIqd, period } = wallet;
  let hint = say("evenHint");
  if (dueToCodiqIqd > 0) hint = say("youOweHint");
  else if (dueToMerchantIqd > 0) hint = say("owesYouHint");

  return (
    <section
      data-testid="merchant-wallet"
      className="rounded-3xl bg-gradient-to-l from-codiq-brand-deep to-codiq-brand-coin px-5 py-5 text-white shadow-sm sm:px-6 sm:py-6"
    >
      <p className="flex items-center gap-2 text-xs font-bold tracking-wide text-white/80">
        <Wallet className="h-4 w-4" /> {say("wallet")}
      </p>
      <div className="mt-2 flex flex-wrap gap-x-10 gap-y-3">
        {dueToCodiqIqd > 0 || dueToMerchantIqd === 0 ? (
          <Headline label={say("youOwe")} amount={dueToCodiqIqd} testId="wallet-you-owe" />
        ) : null}
        {dueToMerchantIqd > 0 ? (
          <Headline label={say("owesYou")} amount={dueToMerchantIqd} testId="wallet-owes-you" />
        ) : null}
      </div>
      <p className="mt-1 text-[13px] font-semibold text-white/85">{hint}</p>
      <div className="mt-4 grid gap-2.5 sm:grid-cols-3">
        {walletParts(wallet).map((part) => (
          <div key={part.label} className="rounded-2xl bg-white/10 px-3.5 py-2.5">
            <p className="text-[11px] font-semibold text-white/70">{part.label}</p>
            <p className="mt-0.5 text-sm font-bold tabular-nums">{part.value}</p>
          </div>
        ))}
      </div>
      <div className="mt-4 space-y-1 border-t border-white/15 pt-3 text-xs leading-6 text-white/80">
        <p>{period.from ? say("since", { from: day(period.from) }) : say("sinceStart")}</p>
        <p data-testid="wallet-cash-note">
          {say("cashNote")}{" "}
          {storeSlug ? (
            <Link
              href={`/merchant/stores/${encodeURIComponent(storeSlug)}/dashboard/orders/delivery`}
              className="font-bold text-white underline"
            >
              {say("cashLink")}
            </Link>
          ) : null}
        </p>
      </div>
    </section>
  );
}
