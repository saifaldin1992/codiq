import { CheckCircle2, PackageCheck, RefreshCw, ShieldCheck } from "lucide-react";
import { Link } from "wouter";
import { LoyaltyRedeem } from "@/components/LoyaltyRedeem";
import { BelowMinimum } from "@/components/storefront/order-terms";
import { Button } from "@/components/ui/button";
import { t } from "@/i18n";
import { lineName } from "@/lib/line-name";
import { iqd } from "@/lib/locale";
import { CouponBox } from "./CouponBox";
import { Sums } from "./OrderSums";
import type { OrderView } from "./sums";

const POLICY_LABELS = {
  return: "سياسة الإرجاع والاستبدال",
  privacy: "سياسة الخصوصية",
  delivery: "سياسة التوصيل",
} as const;

/** The order in one column: its lines, the coupon, the points, and the total. */
export function SummaryCard({ order }: { order: OrderView }) {
  const { cart, customer, slug, deliveryError, total } = order;
  const { payableForGoods, setLoyaltyPoints, setLoyaltyDiscountIqd } = order;
  return (
    <aside className="h-fit rounded-[26px] bg-codiq-brand-deep p-6 text-white shadow-lg">
      <div className="flex items-center gap-2">
        <PackageCheck className="h-5 w-5" />
        <h2 className="font-black">ملخص الطلب</h2>
      </div>
      <Lines items={cart.items} />
      <CouponBox order={order} />
      {customer ? (
        <LoyaltyRedeem
          slug={slug}
          payableForGoodsIqd={payableForGoods}
          onChange={setLoyaltyPoints}
          onDiscount={setLoyaltyDiscountIqd}
        />
      ) : null}
      <Sums order={order} />
      {deliveryError ? (
        <p
          role="alert"
          className="mt-4 rounded-xl bg-codiq-deep-caution/15 p-3 text-xs leading-5 text-codiq-deep-caution"
        >
          {deliveryError}
        </p>
      ) : null}
      <div className="mt-5 flex justify-between border-t border-white/15 pt-5 text-base">
        <span>الإجمالي النهائي</span>
        <strong className="tabular-nums">{iqd(total)}</strong>
      </div>
      <div className="mt-5 flex gap-2 rounded-2xl bg-white/10 p-3 text-xs leading-5 text-white/85">
        <ShieldCheck className="h-4 w-4 shrink-0" />
        {t("checkout.promise")}
      </div>
      <BelowMinimum
        left={order.below}
        minimumIqd={order.config?.minOrderIqd}
        className="mt-5 text-codiq-deep-caution"
      />
      <SubmitButton order={order} />
      <Policies order={order} />
      <Link
        href={`/store/${slug}/cart`}
        className="mt-4 flex items-center justify-center gap-2 text-sm font-bold text-white/80 hover:text-white"
      >
        <RefreshCw className="h-3.5 w-3.5" />
        العودة إلى السلة
      </Link>
    </aside>
  );
}

function SubmitButton({ order }: { order: OrderView }) {
  const { submitting, loadingAddresses, loadingQuote, canSubmit, applyingCoupon, method } = order;
  return (
    <Button
      type="submit"
      data-testid="checkout-submit"
      disabled={submitting || loadingAddresses || loadingQuote || applyingCoupon || !canSubmit}
      className="mt-5 h-12 w-full bg-codiq-surface font-black text-codiq-accent-strong hover:bg-codiq-accent-soft"
    >
      <CheckCircle2 className="ml-2 h-4 w-4" />
      {submitting ? "جارٍ تأكيد الطلب…" : `تأكيد الطلب — ${method.displayName}`}
    </Button>
  );
}

function Policies({ order: { config, slug } }: { order: OrderView }) {
  return config?.policies?.length ? (
    <p className="mt-3 text-center text-[11px] leading-5 text-white/70">
      بتأكيد الطلب أنت توافق على{" "}
      {config.policies.map((kind, index) => (
        <span key={kind}>
          {index ? " و" : ""}
          <Link href={`/store/${slug}/policies/${kind}`} className="underline hover:text-white">
            {POLICY_LABELS[kind]}
          </Link>
        </span>
      ))}
      .
    </p>
  ) : null;
}

function Lines({ items }: { items: OrderView["cart"]["items"] }) {
  return (
    <ul className="mt-5 space-y-3 border-b border-white/15 pb-5 text-sm">
      {items.map((item) => (
        <li key={item.id} className="flex justify-between gap-4">
          <span className="line-clamp-1">
            {lineName(item.product?.name ?? "منتج", item.variant?.name)} × {item.quantity}
          </span>
          <span className="shrink-0 font-bold tabular-nums">
            {iqd(item.priceSnapshotIqd * item.quantity)}
          </span>
        </li>
      ))}
    </ul>
  );
}
