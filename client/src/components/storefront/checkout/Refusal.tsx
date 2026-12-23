import { useEffect, useRef } from "react";
import { UserRound } from "lucide-react";
import { Link } from "wouter";
import { ErrorState } from "@/components/StorefrontStates";
import { Notice } from "@/components/ui/notice";
import { t } from "@/i18n";
import { iqd } from "@/lib/locale";
import { signInHref } from "./look";
import type { OrderView } from "./sums";

/**
 * Why the order was not placed: the lines the server refused, a price that moved, or an account
 * to sign in to. It is brought into view — on a phone the button is a screen below it.
 */
export function Refusal({ order }: { order: OrderView }) {
  const { pageError, priceMoved, customer, loadAddresses, accountExists, slug } = order;
  const place = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!pageError) return;
    place.current?.scrollIntoView({ block: "center" });
    place.current?.focus({ preventScroll: true });
  }, [pageError]);
  return pageError ? (
    <div ref={place} tabIndex={-1} className="space-y-2 outline-none">
      {priceMoved ? (
        <Notice tone="warning" testId="checkout-price-moved">
          <strong className="block font-black">{t("checkout.price.title")}</strong>
          {pageError}
        </Notice>
      ) : (
        <ErrorState message={pageError} retry={customer ? () => void loadAddresses() : undefined} />
      )}
      <RefusedLines order={order} />
      {accountExists ? (
        <Link
          href={signInHref(slug)}
          className="inline-flex items-center gap-1.5 text-sm font-bold text-codiq-accent hover:underline"
        >
          <UserRound className="h-4 w-4" />
          سجّل الدخول بهذا الرقم لإتمام الطلب
        </Link>
      ) : null}
    </div>
  ) : null;
}

type Line = OrderView["refused"][number];

function whyRefused(line: Line) {
  if (line.reason === "price_changed")
    return t("checkout.price.line", { was: iqd(line.wasIqd ?? 0), now: iqd(line.nowIqd ?? 0) });
  if (line.reason === "unavailable") return "لم يعد متاحاً";
  if (line.reason === "order_limit") return `الحدّ الأقصى ${line.available} لكل طلب`;
  if (line.available === 0) return "نفد المخزون";
  return `طلبت ${line.requested} والمتاح ${line.available}`;
}

function RefusedLines({ order: { refused, slug } }: { order: OrderView }) {
  return refused.length ? (
    <ul
      data-testid="checkout-refused-lines"
      className="space-y-1.5 rounded-2xl border border-[var(--storefront-border)] bg-[var(--storefront-surface)] p-4 text-sm text-[var(--storefront-text)]"
    >
      {refused.map((line) => (
        <li key={line.cartItemId} className="flex flex-wrap items-baseline justify-between gap-2">
          <span className="font-bold">
            {line.productName ?? "منتج لم يعد متاحاً"}
            {line.variantName ? (
              <span className="font-semibold text-[var(--storefront-muted)]">
                {" "}
                — {line.variantName}
              </span>
            ) : null}
          </span>
          <span className="text-xs text-[var(--storefront-muted)]">{whyRefused(line)}</span>
        </li>
      ))}
      <li className="pt-1">
        <Link
          href={`/store/${slug}/cart`}
          className="text-xs font-bold text-[var(--storefront-accent)] hover:underline"
        >
          عدّل السلة
        </Link>
      </li>
    </ul>
  ) : null;
}
