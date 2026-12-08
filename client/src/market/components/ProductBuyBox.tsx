/**
 * The product page's buy box, and the slim bar that stands in for it.
 *
 * The box sits in the page like any other section (quantity, the button, what
 * happened, the cap, the store's own checkout). While it is off screen, a
 * one-row bar above the tab bar carries the price and the same button — the
 * usual store-theme pattern. It used to be one tall sticky block that hid the
 * product's name and price on a phone.
 */
import { useEffect, useRef, useState, type RefObject } from "react";
import { Link } from "wouter";
import { CircleAlert, CircleCheck, LoaderCircle, Minus, Plus, ShoppingBag } from "lucide-react";
import { iqd, type MarketProductDetail } from "../market-products";

type BuyBoxProps = {
  product: MarketProductDetail;
  unitPrice: number;
  quantity: number;
  maxQuantity: number;
  onQuantity: (quantity: number) => void;
  onAdd: () => void;
  adding: boolean;
  added: string | null;
  addFailure: string | null;
  signedIn: boolean;
};

const addButton =
  "flex flex-1 items-center justify-center gap-2 rounded-full bg-[var(--codiq-accent)] py-3 " +
  "text-sm font-black text-[var(--codiq-surface)] disabled:bg-[var(--codiq-neutral-soft)] " +
  "disabled:text-[var(--codiq-text-muted)]";
const miniBar =
  "fixed inset-x-0 bottom-[calc(5.5rem+env(safe-area-inset-bottom))] z-20 mx-auto w-full " +
  "max-w-[560px] px-4";
const note = "text-center text-[11px] text-[var(--codiq-text-muted)]";

/** Whether the element shows in the strip between the sticky header and the tab bar. */
function useOnScreen(ref: RefObject<HTMLElement | null>) {
  const [onScreen, setOnScreen] = useState(true);
  useEffect(() => {
    const node = ref.current;
    if (!node || typeof IntersectionObserver === "undefined") return;
    const height = (selector: string) =>
      Math.round(document.querySelector(selector)?.getBoundingClientRect().height ?? 0);
    const top = height("header");
    const bottom = height('nav[aria-label="التنقّل الرئيسيّ"]');
    const observer = new IntersectionObserver(([entry]) => setOnScreen(entry.isIntersecting), {
      rootMargin: `-${top}px 0px -${bottom}px 0px`,
    });
    observer.observe(node);
    return () => observer.disconnect();
  }, [ref]);
  return onScreen;
}

function AddButton({ props, testId }: { props: BuyBoxProps; testId: string }) {
  const { product, adding } = props;
  return (
    <button
      type="button"
      onClick={props.onAdd}
      disabled={!product.isAvailable || adding}
      className={addButton}
      data-testid={testId}
    >
      {adding ? (
        <LoaderCircle className="h-4 w-4 animate-spin" />
      ) : (
        <ShoppingBag className="h-4 w-4" />
      )}{" "}
      {product.isAvailable
        ? `${product.isPreorder ? "احجز" : "أضف إلى السلة"} · ${iqd(props.unitPrice * props.quantity)}`
        : "غير متوفّر حالياً"}
    </button>
  );
}

function QuantityStepper({ props }: { props: BuyBoxProps }) {
  const { quantity, onQuantity } = props;
  return (
    <div className="flex items-center gap-2 rounded-full border border-[var(--codiq-border)] px-1">
      <button
        type="button"
        aria-label="زيادة"
        disabled={quantity >= props.maxQuantity}
        onClick={() => onQuantity(quantity + 1)}
        className="p-2 disabled:opacity-30"
        data-testid="market-product-plus"
      >
        <Plus className="h-4 w-4" />
      </button>
      <span
        className="min-w-6 text-center text-sm font-black"
        data-testid="market-product-quantity"
      >
        {quantity.toLocaleString("ar-IQ")}
      </span>
      <button
        type="button"
        aria-label="إنقاص"
        disabled={quantity <= 1}
        onClick={() => onQuantity(quantity - 1)}
        className="p-2 disabled:opacity-30"
      >
        <Minus className="h-4 w-4" />
      </button>
    </div>
  );
}

function BuyBoxNotes({ props }: { props: BuyBoxProps }) {
  const { product, added, addFailure } = props;
  return (
    <>
      {added ? (
        <p
          className="flex items-center justify-between gap-2 text-xs font-semibold text-[var(--codiq-success)]"
          data-testid="market-product-added"
        >
          <span className="flex items-center gap-1">
            <CircleCheck className="h-4 w-4" /> {added}
          </span>
          <Link href="/cart" className="font-bold text-[var(--codiq-accent)]">
            افتح السلة
          </Link>
        </p>
      ) : null}
      {addFailure ? (
        <p
          className="flex items-center gap-1 text-xs font-semibold text-[var(--codiq-danger)]"
          data-testid="market-product-add-error"
        >
          <CircleAlert className="h-4 w-4" /> {addFailure}
        </p>
      ) : null}
      {!props.signedIn && product.isAvailable ? (
        <p className={note}>ستُطلب منك رقم هاتفك لحفظ السلة.</p>
      ) : null}
      {product.maxPerOrder ? (
        <p className={note} data-testid="market-product-limit">
          الحدّ الأقصى {product.maxPerOrder.toLocaleString("ar-IQ")} لكل طلب
        </p>
      ) : null}
      <a
        href={product.storefrontPath}
        className={`block font-semibold underline ${note}`}
        data-testid="market-product-buy"
      >
        أو تسوّق من صفحة المتجر
      </a>
    </>
  );
}

export function ProductBuyBox(props: BuyBoxProps) {
  const box = useRef<HTMLDivElement>(null);
  const boxOnScreen = useOnScreen(box);
  return (
    <>
      <div
        ref={box}
        className="space-y-2 rounded-[24px] bg-[var(--codiq-surface)] p-3 shadow-sm"
        data-testid="market-product-buy-box"
      >
        <div className="flex items-center gap-3">
          <QuantityStepper props={props} />
          <AddButton props={props} testId="market-product-add" />
        </div>
        <BuyBoxNotes props={props} />
      </div>
      {boxOnScreen ? null : (
        <div className={miniBar} data-testid="market-product-mini-bar">
          <div className="flex items-center gap-3 rounded-full bg-[var(--codiq-surface)] p-1.5 shadow-lg">
            {props.added ? (
              <Link
                href="/cart"
                className="flex items-center gap-1 px-2 text-xs font-bold text-[var(--codiq-success)]"
              >
                <CircleCheck className="h-4 w-4" /> في السلة · افتحها
              </Link>
            ) : null}
            <AddButton props={props} testId="market-product-mini-add" />
          </div>
        </div>
      )}
    </>
  );
}
