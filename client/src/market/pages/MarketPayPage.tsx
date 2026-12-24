/**
 * Marketplace M13a — «الدفع». Where a card order goes after checkout: the
 * gateway's page. With the TEST provider this page plays the gateway (pay or
 * refuse); with a real one the shopper pays there and returns here. Either
 * way the status shown is the server's, which only the gateway's signed
 * notification changes — so it checks again while waiting.
 */
import { useCallback, useEffect, useState } from "react";
import { Link, useParams } from "wouter";
import { CircleAlert, CircleCheck, CreditCard, TimerOff } from "lucide-react";
import { accountCall, useShopper } from "../market-shopper";
import { MarketSignIn } from "./MarketSignInPages";
import { iqd, LOCALE } from "@/lib/locale";
import { Notice } from "@/components/ui/notice";
import { LoadingLine } from "@/components/ui/loading-line";
import { Card } from "@/components/ui/card";
import { Button, buttonLook } from "@/components/ui/button";

type Payment = {
  id: string;
  method: string;
  status: string;
  statusLabel: string;
  amountIqd: number;
  expiresAt: string;
  testProvider: boolean;
  order: { id: string; orderNumber: string; status: string; storeName: string } | null;
};

export function MarketPayPage() {
  const { id = "" } = useParams<{ id: string }>();
  const { status, shopper } = useShopper();
  const [payment, setPayment] = useState<Payment | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  /** `again`: the page has its payment and is only waiting for it to change. */
  const load = useCallback(
    async (again = false) => {
      try {
        const url = `/api/market/payments/${encodeURIComponent(id)}`;
        setPayment((await accountCall<{ payment: Payment }>(url, { background: again })).payment);
      } catch (error) {
        if (!again) setFailure((error as Error).message);
      }
    },
    [id]
  );
  useEffect(() => {
    if (shopper) void load();
  }, [shopper, load]);
  useEffect(() => {
    if (!payment || (payment.status !== "pending" && payment.status !== "failed")) return;
    const timer = window.setInterval(() => void load(true), 4000);
    return () => window.clearInterval(timer);
  }, [payment, load]);

  if (status === "loading") return null;
  if (!shopper) return <MarketSignIn />;
  async function answer(outcome: "approve" | "decline") {
    setBusy(true);
    setFailure(null);
    try {
      setPayment(
        (
          await accountCall<{ payment: Payment }>(
            `/api/market/payments/${encodeURIComponent(id)}/test-provider`,
            { method: "POST", body: JSON.stringify({ outcome }) }
          )
        ).payment
      );
    } catch (error) {
      setFailure((error as Error).message);
    } finally {
      setBusy(false);
    }
  }
  if (!payment)
    return failure ? (
      <Notice tone="danger">{failure}</Notice>
    ) : (
      <LoadingLine className="py-10 text-center" />
    );
  const open = payment.status === "pending" || payment.status === "failed";
  return (
    <div className="space-y-4" data-testid="market-pay">
      <h1 className="text-xl font-black text-codiq-text">الدفع الإلكترونيّ</h1>
      <Card as="section" look="md" className="space-y-2">
        <p className="flex items-center gap-2 text-sm font-bold text-codiq-text">
          <CreditCard className="h-5 w-5 text-codiq-accent" />{" "}
          {payment.order ? `طلب ${payment.order.orderNumber} من ${payment.order.storeName}` : "طلب"}
        </p>
        <p
          className="font-display text-2xl font-extrabold text-codiq-text"
          data-testid="market-pay-amount"
        >
          {iqd(payment.amountIqd)}
        </p>
        <p className="text-xs font-bold" data-testid="market-pay-status">
          {payment.status === "paid" ? (
            <span className="text-codiq-success">
              <CircleCheck className="ml-1 inline h-4 w-4" />
              {payment.statusLabel}
            </span>
          ) : payment.status === "expired" ? (
            <span className="text-codiq-danger">
              <TimerOff className="ml-1 inline h-4 w-4" />
              {payment.statusLabel} — أُلغي الطلب ولم يُحتسب أيّ مبلغ.
            </span>
          ) : payment.status === "failed" ? (
            <span className="text-codiq-danger">
              <CircleAlert className="ml-1 inline h-4 w-4" />
              {payment.statusLabel} — يمكنك المحاولة مرّة أخرى قبل{" "}
              {new Date(payment.expiresAt).toLocaleTimeString(LOCALE, {
                hour: "numeric",
                minute: "2-digit",
                timeZone: "Asia/Baghdad",
              })}
              .
            </span>
          ) : (
            <span className="text-codiq-text-secondary">{payment.statusLabel}</span>
          )}
        </p>
      </Card>
      {open && payment.testProvider ? (
        <section
          className="space-y-3 rounded-[24px] border-2 border-dashed border-codiq-warning bg-codiq-warning-soft p-4"
          data-testid="market-pay-test-gateway"
        >
          <p className="text-xs font-bold text-codiq-warning">
            بوابة دفع تجريبيّة — لا تُسحب أيّ أموال. في الإنتاج تظهر هنا صفحة البنك.
          </p>
          <div className="grid grid-cols-2 gap-2">
            <Button
              type="button"
              disabled={busy}
              onClick={() => void answer("approve")}
              data-testid="market-pay-approve"
            >
              ادفع {iqd(payment.amountIqd)}
            </Button>
            <Button
              variant="outline"
              type="button"
              disabled={busy}
              onClick={() => void answer("decline")}
              className="text-codiq-danger border-codiq-danger"
              data-testid="market-pay-decline"
            >
              رفض البطاقة
            </Button>
          </div>
        </section>
      ) : null}
      <Notice tone="danger" size="sm">
        {failure}
      </Notice>
      {payment.order ? (
        <Link
          href={`/orders/${payment.order.id}`}
          className={buttonLook({ variant: "outline-accent" })}
          data-testid="market-pay-order"
        >
          عرض الطلب
        </Link>
      ) : null}
    </div>
  );
}
