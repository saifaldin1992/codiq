import { Banknote, Trash2, Undo2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { t } from "@/i18n";
import { iqd } from "@/lib/locale";
import { CartRow } from "./CartRow";
import { money } from "./shared";
import type { TillView } from "./use-till";

/** What is being sold, the discount, and «حصّل». */
export function Cart({ till }: { till: TillView }) {
  const { cart, openPayment, asking } = till;
  return (
    <aside className="w-full shrink-0 lg:sticky lg:top-[84px] lg:w-[400px]">
      <Card>
        <CartHead till={till} />

        {cart.length === 0 ? (
          <p className="rounded-2xl bg-codiq-surface-sunken px-4 py-6 text-center text-xs leading-6 text-codiq-text-muted">
            مرّر باركوداً أو اختر من الشبكة لإضافة أول صنف.
          </p>
        ) : (
          <ul className="space-y-2">
            {cart.map((line) => (
              <CartRow key={line.variantId} line={line} till={till} />
            ))}
          </ul>
        )}

        <UndoClear till={till} />
        <CartSums till={till} />

        <Button
          data-testid="till-collect"
          disabled={cart.length === 0 || asking}
          onClick={openPayment}
          className="mt-4 w-full gap-2 py-6 text-lg font-bold"
        >
          <Banknote className="h-5 w-5" /> حصّل
          <span className="rounded-md bg-white/20 px-1.5 py-0.5 text-[11px] font-bold" dir="ltr">
            F2
          </span>
        </Button>

        <p className="mt-3 text-center text-[11px] leading-5 text-codiq-text-muted" dir="ltr">
          Enter = مسح/إضافة · F2 أو Ctrl+Enter = حصّل · Esc = إغلاق/مسح
        </p>
      </Card>
    </aside>
  );
}

/** «إفراغ» asks nothing: one press brings the cart back. */
function UndoClear({ till: { cart, cleared, undoClear } }: { till: TillView }) {
  if (!cleared || cart.length > 0) return null;
  return (
    <Button
      variant="outline"
      size="sm"
      data-testid="till-cart-undo"
      className="mt-3 w-full"
      onClick={undoClear}
    >
      <Undo2 className="h-4 w-4" /> {t("till.undoClear")}
    </Button>
  );
}

function CartHead({ till: { cart, clearCart } }: { till: TillView }) {
  return (
    <div className="mb-4 flex items-center justify-between">
      <h2 className="text-sm font-bold">
        السلة
        {cart.length > 0 && (
          <Badge tone="accent" size="sm" className="ms-2 tabular-nums">
            {money.format(cart.length)}
          </Badge>
        )}
      </h2>
      {cart.length > 0 && (
        <Button
          variant="ghost"
          size="sm"
          data-testid="till-clear-cart"
          className="gap-1.5 text-xs font-bold text-codiq-text-muted"
          onClick={clearCart}
        >
          <Trash2 className="h-3.5 w-3.5" /> إفراغ
        </Button>
      )}
    </div>
  );
}

function CartSums({
  till: { subtotal, discountText, editDiscount, settleDiscount, total },
}: {
  till: TillView;
}) {
  return (
    <div className="mt-4 space-y-2 border-t border-codiq-border pt-4">
      <div className="flex items-center justify-between text-xs text-codiq-text-secondary">
        <span>المجموع</span>
        <span className="font-bold tabular-nums">{iqd(subtotal)}</span>
      </div>
      <label className="flex items-center justify-between gap-3 text-xs text-codiq-text-secondary">
        <span>الخصم (د.ع)</span>
        <Input
          data-testid="till-discount"
          inputMode="numeric"
          value={discountText}
          onChange={(event) => editDiscount(event.target.value)}
          onBlur={settleDiscount}
          placeholder="0"
          className="h-9 w-28 rounded-xl text-end tabular-nums"
        />
      </label>
      <div className="flex items-center justify-between pt-1">
        <span className="text-sm font-bold">الإجمالي</span>
        <span
          data-testid="till-total"
          className="font-display text-2xl font-extrabold tabular-nums text-codiq-accent-strong"
        >
          {iqd(total)}
        </span>
      </div>
    </div>
  );
}
