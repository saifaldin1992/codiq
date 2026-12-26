/** ق-524 — how far the cart is from the merchant's free delivery. Takes the colour around it. */
import { leftToFree } from "@shared/storefront/free-delivery";
import { t } from "@/i18n";
import { iqd } from "@/lib/locale";

export function FreeDeliveryLine({ left, goodsIqd }: { left: number | null; goodsIqd: number }) {
  if (left === null) return null;
  const done = left === 0 ? 100 : Math.floor((goodsIqd / (goodsIqd + left)) * 100);
  return (
    <div data-testid="free-delivery-left" className="space-y-1.5 text-xs font-bold">
      <p>{left ? t("freeDelivery.left", { left: iqd(left) }) : t("freeDelivery.reached")}</p>
      <div aria-hidden className="h-1.5 overflow-hidden rounded-full bg-current/15">
        <div className="h-full rounded-full bg-current" style={{ width: `${done}%` }} />
      </div>
    </div>
  );
}

type CartProps = { free: boolean; goodsIqd: number; fromIqd?: number };

/** The cart's delivery row: free already, or known once he says where. */
export function CartDelivery({ free, goodsIqd, fromIqd }: CartProps) {
  return (
    <>
      <div className="flex justify-between">
        <dt className="text-[var(--storefront-muted)]">{t("freeDelivery.label")}</dt>
        <dd
          data-testid="cart-delivery"
          className="text-xs font-semibold text-[var(--storefront-muted)]"
        >
          {t(free ? "freeDelivery.free" : "freeDelivery.later")}
        </dd>
      </div>
      <div className="text-[var(--storefront-accent)]">
        <FreeDeliveryLine
          left={free ? (fromIqd ? 0 : null) : leftToFree(goodsIqd, fromIqd)}
          goodsIqd={goodsIqd}
        />
      </div>
    </>
  );
}
