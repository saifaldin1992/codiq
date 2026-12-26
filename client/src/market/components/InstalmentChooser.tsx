/**
 * Marketplace M13a (F9) — «أقساط» at checkout: each lender's answer for this
 * order (an account, enough capacity, the fewest months), the terms with their
 * monthly amount, then a code the lender sends to confirm. The plan covers the
 * goods; the delivery fee is paid in cash at the door.
 */
import { useState } from "react";
import { CircleAlert, LoaderCircle } from "lucide-react";
import { accountCall } from "../market-shopper";
import { iqd, LOCALE } from "@/lib/locale";
import { TextField } from "@/components/ui/field";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";

const dimmed = (lender: { available: boolean }) => (lender.available ? "" : "opacity-60");

export type InstalmentOffer = {
  goodsIqd: number;
  cashPrice: boolean;
  deliveryPaidInCash: boolean;
  lenders: {
    id: string;
    name: string;
    available: boolean;
    reason: string | null;
    capacityIqd: number | null;
    minMonths: number;
    terms: { months: number; monthlyIqd: number; feeIqd: number; totalIqd: number }[];
  }[];
};
export type InstalmentPlan = {
  paymentId: string;
  lender: string;
  months: number;
  monthlyIqd: number;
  feeIqd: number;
  totalIqd: number;
  sentTo: string;
};

type Props = {
  slug: string;
  offer: InstalmentOffer;
  request: {
    addressId: string | null;
    fulfilment: "delivery" | "pickup";
    couponCode: string | null;
    platformCouponWalletId: string | null;
  };
  plan: InstalmentPlan | null;
  onPlan: (plan: InstalmentPlan | null) => void;
  code: string;
  onCode: (code: string) => void;
};

export function InstalmentChooser({ slug, offer, request, plan, onPlan, code, onCode }: Props) {
  const [lenderId, setLenderId] = useState<string | null>(
    offer.lenders.find((entry) => entry.available)?.id ?? null
  );
  const [months, setMonths] = useState<number | null>(null);
  const [sending, setSending] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const chosen = offer.lenders.find((entry) => entry.id === lenderId) ?? null;

  async function sendCode() {
    if (!chosen || !months) return;
    setSending(true);
    setFailure(null);
    try {
      onPlan(
        await accountCall<InstalmentPlan>(
          `/api/market/checkout/${encodeURIComponent(slug)}/instalments`,
          {
            method: "POST",
            body: JSON.stringify({
              ...{ lender: chosen.id, months, ...request },
              addressId: request.addressId ?? undefined,
            }),
          }
        )
      );
      onCode("");
    } catch (error) {
      setFailure((error as Error).message);
      onPlan(null);
    } finally {
      setSending(false);
    }
  }

  return (
    <div
      className="space-y-3 rounded-2xl bg-codiq-surface-sunken p-3"
      data-testid="market-instalments"
    >
      <p className="text-xs text-codiq-text-secondary">
        يُقسَّط ثمن المنتجات {iqd(offer.goodsIqd)}
        {offer.cashPrice ? " — بسعر الكاش بلا رسوم" : ""}. رسوم التوصيل تُدفع نقداً عند الاستلام.
      </p>
      <div className="space-y-2">
        {offer.lenders.map((entry) => (
          <Card
            as="label"
            look="sm line"
            key={entry.id}
            className={`block ${lenderId === entry.id ? "border-codiq-accent" : ""} ${dimmed(entry)}`}
            data-testid={`market-instalments-lender-${entry.id}`}
          >
            <span className="flex items-center gap-2 text-sm font-bold text-codiq-text">
              <input
                type="radio"
                name="lender"
                disabled={!entry.available}
                checked={lenderId === entry.id}
                onChange={() => {
                  setLenderId(entry.id);
                  setMonths(null);
                  onPlan(null);
                }}
              />
              {entry.name}
            </span>
            {entry.available ? (
              <span className="text-[11px] text-codiq-text-muted">
                السعة المتاحة {iqd(entry.capacityIqd ?? 0)} · أقلّ مدّة{" "}
                {entry.minMonths.toLocaleString(LOCALE)} أشهر
              </span>
            ) : (
              <span
                className="text-[11px] text-codiq-danger"
                data-testid="market-instalments-reason"
              >
                {entry.reason}
              </span>
            )}
          </Card>
        ))}
      </div>
      {chosen?.available ? (
        <div className="grid grid-cols-2 gap-2" data-testid="market-instalments-terms">
          {chosen.terms.map((term) => (
            <button
              key={term.months}
              type="button"
              aria-pressed={months === term.months}
              onClick={() => {
                setMonths(term.months);
                onPlan(null);
              }}
              className={`rounded-2xl border p-2 text-right ${months === term.months ? "border-codiq-accent bg-codiq-accent-soft" : "border-codiq-border bg-codiq-surface"}`}
              data-testid={`market-instalments-term-${term.months}`}
            >
              <span className="block text-xs font-bold text-codiq-text">
                {term.months.toLocaleString(LOCALE)} أشهر
              </span>
              <span className="block text-sm font-black text-codiq-accent">
                {iqd(term.monthlyIqd)} / شهر
              </span>
              <span className="text-[10px] text-codiq-text-muted">
                {term.feeIqd
                  ? `رسوم ${iqd(term.feeIqd)} · الإجماليّ ${iqd(term.totalIqd)}`
                  : "بلا رسوم"}
              </span>
            </button>
          ))}
        </div>
      ) : null}
      {chosen?.available && months && !plan ? (
        <Button
          variant="outline-accent"
          size="xs"
          type="button"
          onClick={() => void sendCode()}
          disabled={sending}
          className="w-full"
          data-testid="market-instalments-send"
        >
          {sending ? <LoaderCircle className="ml-1 inline h-4 w-4 animate-spin" /> : null} أرسل رمز
          التأكيد من {chosen.name}
        </Button>
      ) : null}
      {plan ? (
        <div className="space-y-2" data-testid="market-instalments-plan">
          <p className="text-xs font-semibold text-codiq-text">
            {plan.months.toLocaleString(LOCALE)} أشهر × {iqd(plan.monthlyIqd)} — أرسلنا الرمز إلى{" "}
            <span dir="ltr">{plan.sentTo}</span>
          </p>
          <TextField
            value={code}
            onChange={(event) => onCode(event.target.value.replace(/\D/g, "").slice(0, 6))}
            inputMode="numeric"
            autoComplete="one-time-code"
            placeholder="رمز من ٦ أرقام"
            dir="ltr"
            className="text-center text-lg tracking-[0.4em]"
            data-testid="market-instalments-code"
          />
        </div>
      ) : null}
      {failure ? (
        <p
          className="flex items-center gap-2 text-xs font-semibold text-codiq-danger"
          data-testid="market-instalments-error"
        >
          <CircleAlert className="h-4 w-4" /> {failure}
        </p>
      ) : null}
    </div>
  );
}
