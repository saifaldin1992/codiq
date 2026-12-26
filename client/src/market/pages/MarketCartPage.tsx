/**
 * السلة — one basket across stores, shown store by store, each with its own
 * «إتمام الشراء». A line that can no longer be bought as it stands says why
 * and what to do, and holds its store back until it is fixed.
 */
import { useState } from "react";
import { Link } from "wouter";
import {
  LoaderCircle,
  Minus,
  Package,
  Plus,
  ShoppingBag,
  Store,
} from "lucide-react";
import { useShopper } from "../market-shopper";
import { cartWrite, PROBLEM_TEXT, useMarketCart } from "../market-cart";
import type { CartLine, CartStore } from "../market-cart";
import { CartLoadFailed, useMarketCartFailed } from "../components/CartLoadFailed";
import { MarketSignIn } from "./MarketSignInPages";
import { MarketEmptyState } from "../MarketEmptyState";
import { askConfirm } from "@/components/ui/confirm-dialog";
import { Notice } from "@/components/ui/notice";
import { iqd, LOCALE } from "@/lib/locale";
import { LoadingLine } from "@/components/ui/loading-line";
import { BelowMinimum } from "@/components/storefront/order-terms";
import { FreeDeliveryLine } from "@/components/storefront/free-delivery-line";
import { Card } from "@/components/ui/card";
import { MarketButtonLink } from "@/market/components/MarketButtonLink";
import { Button, buttonLook } from "@/components/ui/button";
import { DeleteButton, IconButton } from "@/components/ui/icon-button";

export function MarketCartPage() {
  const { status, shopper } = useShopper();
  const cart = useMarketCart();
  const failed = useMarketCartFailed();
  const [failure, setFailure] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  if (status === "loading") return null;
  if (!shopper)
    return (
      <div className="space-y-3" data-testid="market-cart">
        <p className="text-sm text-codiq-text-secondary">
          سجّل الدخول لتحفظ سلتك وتطلب من كل المتاجر.
        </p>
        <MarketSignIn />
      </div>
    );
  if (!cart && failed) return <CartLoadFailed />;
  if (!cart)
    return (
      <LoadingLine className="py-10 text-center" testId="market-cart" />
    );
  if (cart.stores.length === 0)
    return (
      <MarketEmptyState
        testId="market-cart"
        icon={ShoppingBag}
        title="سلتك فارغة"
        body="ابدأ التسوّق واكتشف عروض اليوم."
        action={
          <MarketButtonLink href="/">تصفّح المنتجات</MarketButtonLink>
        }
      />
    );

  const run = async (key: string, url: string, init: RequestInit) => {
    setBusy(key);
    setFailure(null);
    try {
      await cartWrite(url, init);
    } catch (error) {
      setFailure((error as Error).message);
    } finally {
      setBusy(null);
    }
  };
  const anyPriceMoved = cart.stores.some((group) =>
    group.lines.some((line) => line.problem === "price_changed")
  );

  return (
    <div className="space-y-4" data-testid="market-cart">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-black text-codiq-text">
          السلة ({cart.count.toLocaleString(LOCALE)})
        </h1>
        <Button
          variant="text"
          type="button"
          onClick={async () => {
            const options = { confirmLabel: "إفراغ السلة", destructive: true };
            if (await askConfirm("سيتم حذف جميع المنتجات من سلتك. لا يمكن التراجع.", options))
              void run("clear", "/api/market/cart", { method: "DELETE" });
          }}
          className="text-codiq-danger"
          data-testid="market-cart-clear"
        >
          إفراغ السلة
        </Button>
      </div>
      <Notice tone="danger" size="sm" testId="market-cart-error">{failure}</Notice>
      {anyPriceMoved ? (
        <div className="flex items-center justify-between gap-2 rounded-2xl bg-codiq-warning-soft px-3 py-2 text-xs font-semibold text-codiq-warning">
          تغيّرت أسعار بعض المنتجات منذ أضفتها.
          <Button
            variant="outline"
            size="sm"
            type="button"
            onClick={() => void run("accept", "/api/market/cart/accept-prices", { method: "POST" })}
            className="bg-codiq-surface"
            data-testid="market-cart-accept-prices"
          >
            اعتمد الأسعار الجديدة
          </Button>
        </div>
      ) : null}
      {cart.stores.map((group) => (
        <Card
          as="section"
          look="md"
          key={group.store.slug}
          className="space-y-3"
          data-testid={`market-cart-store-${group.store.slug}`}
        >
          <Link
            href={`/s/${encodeURIComponent(group.store.slug)}`}
            className="flex items-center gap-2 text-sm font-black text-codiq-text"
          >
            {group.store.logoUrl ? (
              <img loading="lazy" src={group.store.logoUrl}
                alt="" className="h-8 w-8 rounded-xl object-cover" />
            ) : (
              <Store className="h-5 w-5 text-codiq-accent" />
            )}{" "}
            {group.store.name}
          </Link>
          <ul className="divide-y divide-codiq-border">
            {group.lines.map((line) => (
              <Line
                key={line.id}
                line={line}
                busy={busy === line.id}
                onQuantity={(quantity) =>
                  void run(line.id, `/api/market/cart/items/${line.id}`, {
                    method: "PATCH",
                    body: JSON.stringify({ quantity }),
                  })
                }
                onRemove={() =>
                  void run(line.id, `/api/market/cart/items/${line.id}`, { method: "DELETE" })
                }
              />
            ))}
          </ul>
          <Subtotal group={group} />
          {group.ready && group.leftToMinimumIqd ? null : group.ready ? (
            <Link
              href={`/checkout/${encodeURIComponent(group.store.slug)}`}
              className={buttonLook({ size: "lg", className: "w-full" })}
              data-testid={`market-cart-checkout-${group.store.slug}`}
            >
              إتمام الشراء من {group.store.name}
            </Link>
          ) : (
            <p className="rounded-2xl bg-codiq-surface-sunken px-3 py-2 text-center text-xs text-codiq-text-secondary">
              عدّل المنتجات المعلَّمة أعلاه لإتمام الشراء من هذا المتجر.
            </p>
          )}
        </Card>
      ))}
      <Link href="/" className="block text-center text-xs font-bold text-codiq-accent">
        أضف المزيد
      </Link>
    </div>
  );
}

function Subtotal({ group }: { group: CartStore }) {
  return (
    <>
      <div className="flex items-center justify-between border-t border-codiq-border pt-3">
        <span className="text-xs text-codiq-text-muted">المجموع الفرعيّ</span>
        <span className="text-base font-black text-codiq-text">
          {iqd(group.subtotalIqd)}
        </span>
      </div>
      <div className="text-codiq-accent empty:hidden">
        <FreeDeliveryLine left={group.leftToFreeIqd} goodsIqd={group.subtotalIqd} />
        <BelowMinimum left={group.leftToMinimumIqd} minimumIqd={group.minOrderIqd} />
      </div>
    </>
  );
}

function Line({
  line,
  busy,
  onQuantity,
  onRemove,
}: {
  line: CartLine;
  busy: boolean;
  onQuantity: (quantity: number) => void;
  onRemove: () => void;
}) {
  const max = Math.min(99, line.product.maxPerOrder ?? 99, line.available ?? 99);
  return (
    <li className="flex gap-3 py-3" data-testid={`market-cart-line-${line.id}`}>
      <Link
        href={`/p/${line.product.id}`}
        className="h-20 w-20 shrink-0 overflow-hidden rounded-2xl bg-codiq-surface-sunken"
      >
        {line.product.imageUrl ? (
          <img loading="lazy" src={line.product.imageUrl}
            alt="" className="h-full w-full object-cover" />
        ) : (
          <span className="flex h-full items-center justify-center text-codiq-text-muted">
            <Package className="h-6 w-6" />
          </span>
        )}
      </Link>
      <div className="min-w-0 flex-1 space-y-1">
        <p className="line-clamp-2 text-xs font-bold text-codiq-text">
          {line.product.name}
        </p>
        {line.variant.name ? (
          <p className="text-[11px] text-codiq-text-muted">{line.variant.name}</p>
        ) : null}
        {line.addons.length ? (
          <p className="text-[11px] text-codiq-text-muted">
            + {line.addons.map((addon) => addon.name).join("، ")}
          </p>
        ) : null}
        {line.product.isPreorder ? (
          <p className="text-[11px] font-bold text-codiq-accent">طلب مسبق</p>
        ) : null}
        <p className="text-sm font-black text-codiq-text">
          {line.listPriceIqd && line.problem !== "price_changed" ? (
            <span className="ml-1 text-[11px] font-semibold text-codiq-text-muted line-through">
              {iqd(line.listPriceIqd)}
            </span>
          ) : null}
          {iqd(line.unitPriceIqd)}
          {line.problem === "price_changed" ? (
            <span className="mr-1 text-[11px] font-semibold text-codiq-warning">
              ← {iqd(line.livePriceIqd)}
            </span>
          ) : null}
        </p>
        {line.problem ? (
          <p
            className="text-[11px] font-semibold text-codiq-danger"
            data-testid="market-cart-line-problem"
          >
            {PROBLEM_TEXT[line.problem]}
            {line.problem === "insufficient_stock" && line.available
              ? ` (المتوفّر ${line.available.toLocaleString(LOCALE)})`
              : ""}
          </p>
        ) : null}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 rounded-full border border-codiq-border px-1">
            <IconButton
              icon={Plus}
              label="زيادة"
              disabled={busy || line.quantity >= max}
              onClick={() => onQuantity(line.quantity + 1)}
              data-testid="market-cart-plus"
            />
            <span
              className="min-w-5 text-center text-sm font-bold"
              data-testid="market-cart-quantity"
            >
              {busy ? (
                <LoaderCircle className="inline h-3.5 w-3.5 animate-spin" />
              ) : (
                line.quantity.toLocaleString(LOCALE)
              )}
            </span>
            <IconButton
              icon={Minus}
              label="إنقاص"
              disabled={busy || line.quantity <= 1}
              onClick={() => onQuantity(line.quantity - 1)}
            />
          </div>
          <DeleteButton
            label="حذف المنتج"
            onClick={onRemove}
            disabled={busy}
            data-testid="market-cart-remove"
          />
        </div>
      </div>
    </li>
  );
}
