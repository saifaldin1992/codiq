import { UserRound } from "lucide-react";
import { Link } from "wouter";
import { ErrorState } from "@/components/StorefrontStates";
import { signInHref } from "./look";
import type { OrderView } from "./sums";

/** Why the order was not placed: the lines the server refused, or an account to sign in to. */
export function Refusal({ order }: { order: OrderView }) {
  const { pageError, customer, loadAddresses, accountExists, slug } = order;
  return pageError ? (
    <div className="space-y-2">
      <ErrorState message={pageError} retry={customer ? () => void loadAddresses() : undefined} />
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
          <span className="text-xs text-[var(--storefront-muted)]">
            {line.reason === "unavailable"
              ? "لم يعد متاحاً"
              : line.reason === "order_limit"
                ? `الحدّ الأقصى ${line.available} لكل طلب`
                : line.available === 0
                  ? "نفد المخزون"
                  : `طلبت ${line.requested} والمتاح ${line.available}`}
          </span>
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
