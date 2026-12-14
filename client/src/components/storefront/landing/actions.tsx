/**
 * The buttons under a product's price. A plain page: «أضف إلى السلة» and «اشتري الآن».
 *
 * Ideas study م-1 — a page the merchant's ad template is on for adds a floating «اطلب الآن» and
 * the trust strip. For a GUEST where guest checkout is open, the inline form takes the buttons'
 * place and the floating button brings it into view: his order holds this product alone. For a
 * SIGNED-IN shopper «اطلب الآن» is the ordinary add-then-checkout: the product joins the cart he
 * already has (the owner's rule, 2026-12-14).
 */
import { ShoppingCart, Zap } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useStorefront } from "@/components/StorefrontProvider";
import { StorefrontTrustStrip } from "@/components/StorefrontTrustStrip";
import { t } from "@/i18n";
import { formatIqd } from "@/lib/storefront-api";
import type { LandingProduct } from "./api";
import { LANDING_FORM_ID, LandingOrderForm } from "./form";

type Props = {
  storeSlug: string;
  product: LandingProduct;
  variantId: string | null;
  quantity: number;
  unitPriceIqd: number;
  available: boolean;
  busy: "cart" | "buy" | null;
  signedIn: boolean;
  onAdd: () => void;
  onBuyNow: () => void;
};

function PlainButtons({ available, busy, onAdd, onBuyNow, landing }: ButtonsProps) {
  return (
    <div className="mt-4 grid gap-3 sm:grid-cols-2">
      <Button
        type="button"
        disabled={busy !== null || !available}
        onClick={onAdd}
        className="h-12 rounded-xl bg-[var(--storefront-accent)] font-bold hover:bg-[var(--storefront-accent-hover)]"
      >
        <ShoppingCart className="ml-2 h-4 w-4" />
        {!available
          ? t("landing.soldOut")
          : busy === "cart"
            ? t("landing.adding")
            : t("landing.addToCart")}
      </Button>
      <Button
        type="button"
        variant="outline"
        data-testid="buy-now"
        disabled={busy !== null || !available}
        onClick={onBuyNow}
        className="h-12 rounded-xl border-[var(--storefront-accent)] font-bold text-[var(--storefront-accent)] hover:bg-[var(--storefront-accent-soft)]"
      >
        <Zap className="ml-2 h-4 w-4" />
        {busy === "buy"
          ? t("landing.redirecting")
          : t(landing ? "landing.orderNow" : "landing.buyNow")}
      </Button>
    </div>
  );
}
type ButtonsProps = Pick<Props, "available" | "busy" | "onAdd" | "onBuyNow"> & {
  landing: boolean;
};

/** Fixed to the bottom edge, above the storefront's own bottom bar on a phone. */
function FloatingOrderButton({ label, onClick, disabled }: FloatingProps) {
  return (
    <div className="fixed inset-x-0 bottom-16 z-30 px-4 md:bottom-4">
      <Button
        type="button"
        data-testid="landing-floating"
        disabled={disabled}
        onClick={onClick}
        className="mx-auto flex h-12 w-full max-w-md rounded-full bg-[var(--storefront-accent)] font-black shadow-lg hover:bg-[var(--storefront-accent-hover)]"
      >
        <Zap className="ml-2 h-4 w-4" />
        {label}
      </Button>
    </div>
  );
}
type FloatingProps = { label: string; onClick: () => void; disabled: boolean };

export function ProductActions(props: Props) {
  const { config } = useStorefront();
  const landing = props.product.landing === true;
  const guestForm =
    landing && !props.signedIn && config?.guestCheckout === true && props.variantId !== null;
  const bringForm = () =>
    document.getElementById(LANDING_FORM_ID)?.scrollIntoView({ behavior: "smooth" });
  return (
    <>
      {guestForm && props.available ? (
        <LandingOrderForm
          storeSlug={props.storeSlug}
          variantId={props.variantId as string}
          quantity={props.quantity}
          unitPriceIqd={props.unitPriceIqd}
          freeDelivery={props.product.freeDelivery === true}
        />
      ) : (
        <PlainButtons {...props} landing={landing} />
      )}
      {landing ? (
        <>
          {config?.trustBadges?.length ? (
            <div
              data-testid="landing-trust"
              className="mt-4 overflow-hidden rounded-2xl border border-[var(--storefront-border)]"
            >
              <StorefrontTrustStrip badges={config?.trustBadges} />
            </div>
          ) : null}
          <FloatingOrderButton
            label={t("landing.floating", {
              amount: formatIqd.format(props.unitPriceIqd * props.quantity),
            })}
            disabled={!props.available || props.busy !== null}
            onClick={guestForm ? bringForm : props.onBuyNow}
          />
          <div aria-hidden className="h-20" />
        </>
      ) : null}
    </>
  );
}
