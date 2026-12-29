/**
 * The buttons under a product's price. A plain page: «أضف إلى السلة» and «اشتري الآن».
 *
 * Ideas study م-1 — a page the order form is on for (every product of a store opened since
 * ق-465) adds a floating «اطلب الآن» and the trust strip. For a GUEST where guest checkout is
 * open, the form takes the buttons' place, the cart one step under it, and the floating button
 * brings it into view: his order holds this product alone. For a SIGNED-IN shopper «اطلب الآن»
 * is the ordinary add-then-checkout: the product joins the cart he already has (the owner's
 * rule, 2026-12-14).
 */
import { Suspense } from "react";
import { ShoppingCart, Zap } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useStorefront } from "@/components/StorefrontProvider";
import { StorefrontTrustStrip } from "@/components/StorefrontTrustStrip";
import { t } from "@/i18n";
import { lazyScreen } from "@/lib/lazy-page";
import { lineName } from "@/lib/line-name";
import { formatIqd } from "@/lib/storefront-api";
import type { LandingProduct } from "./api";

// A guest's alone, so its code and its words come to him and not with every store page.
const LandingOrderForm = lazyScreen(() => import("./form"), "LandingOrderForm");
const FORM_PLACE = "landing-order";
const chosenName = ({ product, variantId }: Pick<Props, "product" | "variantId">) =>
  product.variants?.find((variant) => variant.id === variantId)?.name;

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
  /** ق-464: the price on the page is an old one — read the product again, the form untouched. */
  onStale: () => void;
};

function PlainButtons({ available, busy, onAdd, onBuyNow, landing }: ButtonsProps) {
  return (
    <div className="mt-4 grid gap-3 sm:grid-cols-2">
      <Button
        type="button"
        disabled={busy !== null || !available}
        onClick={onAdd}
        className="h-12 bg-[var(--storefront-accent)] font-bold hover:bg-[var(--storefront-accent-hover)]"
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
        className="h-12 border-[var(--storefront-accent)] font-bold text-[var(--storefront-accent)] hover:bg-[var(--storefront-accent-soft)]"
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

/** Under the form (ق-465): a guest who wants more than this one product still has the cart. */
function AddForLater({ busy, onAdd }: Pick<Props, "busy" | "onAdd">) {
  return (
    <Button
      type="button"
      variant="outline"
      data-testid="landing-add"
      disabled={busy !== null}
      onClick={onAdd}
      className="mt-3 h-11 w-full border-[var(--storefront-border)] font-bold text-[var(--storefront-text)]"
    >
      <ShoppingCart className="ml-2 h-4 w-4" />
      {t(busy === "cart" ? "landing.adding" : "landing.addToCart")}
    </Button>
  );
}

/** Fixed to the bottom edge, above the storefront's own bottom bar on a phone. */
function FloatingOrderButton({ label, onClick, disabled }: FloatingProps) {
  return (
    <div className="fixed inset-x-0 bottom-16 z-30 px-4 md:bottom-4">
      <Button
        type="button"
        data-testid="landing-floating"
        disabled={disabled}
        onClick={onClick}
        className="mx-auto flex h-12 w-full max-w-md bg-[var(--storefront-accent)] font-black shadow-lg hover:bg-[var(--storefront-accent-hover)]"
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
    document.getElementById(FORM_PLACE)?.scrollIntoView({ behavior: "smooth" });
  return (
    <>
      {guestForm && props.available ? (
        <div id={FORM_PLACE} className="mt-5 min-h-[36rem] scroll-mt-24">
          <Suspense fallback={null}>
            <LandingOrderForm
              storeSlug={props.storeSlug}
              productId={props.product.id}
              productName={lineName(props.product.name, chosenName(props))}
              variantId={props.variantId as string}
              quantity={props.quantity}
              unitPriceIqd={props.unitPriceIqd}
              freeDelivery={props.product.freeDelivery === true}
              onStale={props.onStale}
            />
          </Suspense>
        </div>
      ) : (
        <PlainButtons {...props} landing={landing} />
      )}
      {guestForm && props.available ? <AddForLater {...props} /> : null}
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
