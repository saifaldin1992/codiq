/**
 * Ideas study م-4 — a bundle's page: the link a merchant puts in his ad. It shows the products
 * the bundle holds, its price against theirs, and one button that puts them all in the cart the
 * shopper already has (his account's when signed in, his cookie's when not); the cart and the
 * checkout then take the saving off for as long as the cart holds the bundle whole.
 */
import "@/i18n/for-customer-buying"; // first: its words
import { useEffect, useRef, useState } from "react";
import { Link, useLocation, useParams } from "wouter";
import { Boxes, ShoppingBag } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useStorefront } from "@/components/StorefrontProvider";
import { ErrorState, LoadingState } from "@/components/StorefrontStates";
import { Notice } from "@/components/ui/notice";
import { usePageName } from "@/hooks/usePageName";
import { t } from "@/i18n";
import { fetchShopperBundle, type ShopperBundle } from "@/lib/bundles";
import {
  type Cart,
  errorMessage,
  formatIqd,
  StorefrontApiError,
  storefrontApi,
} from "@/lib/storefront-api";
import { notifyDone } from "@/lib/notify";

function useBundle(slug: string, bundleId: string) {
  const [bundle, setBundle] = useState<ShopperBundle | null>(null);
  const [error, setError] = useState<{ gone: boolean; message: string } | null>(null);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let live = true;
    setBundle(null);
    setError(null);
    fetchShopperBundle(slug, bundleId)
      .then((found) => live && setBundle(found))
      .catch((caught) => {
        const gone = caught instanceof StorefrontApiError && caught.status === 404;
        if (live) setError({ gone, message: errorMessage(caught) });
      });
    return () => {
      live = false;
    };
  }, [slug, bundleId, attempt]);
  return { bundle, error, retry: () => setAttempt((count) => count + 1) };
}

function BundleItems({ slug, bundle }: { slug: string; bundle: ShopperBundle }) {
  return (
    <ul className="divide-y divide-[var(--storefront-border)]">
      {bundle.items.map((item) => (
        <li key={item.variantId} data-testid="bundle-page-item" className="flex gap-3 py-3">
          <Link
            href={`/store/${slug}/products/${item.productId}`}
            className="h-16 w-16 shrink-0 overflow-hidden rounded-xl bg-[var(--storefront-canvas)]"
          >
            {item.imageId ? (
              <img
                loading="lazy"
                src={storefrontApi.imageUrl(slug, item.productId, item.imageId, "thumb")}
                alt={item.productName}
                className="h-full w-full object-cover"
              />
            ) : null}
          </Link>
          <div className="min-w-0 flex-1">
            <p className="font-bold text-[var(--storefront-text)]">
              {item.productName}
              {item.variantName ? ` — ${item.variantName}` : ""}
            </p>
            <p className="text-sm text-[var(--storefront-muted)] tabular-nums">
              {formatIqd.format(item.quantity)} × {formatIqd.format(item.unitPriceIqd)}
            </p>
            {item.isAvailable ? null : (
              <p className="text-xs font-bold text-codiq-danger">{t("bundles.page.outOfStock")}</p>
            )}
          </div>
        </li>
      ))}
    </ul>
  );
}

function PriceBlock({ bundle }: { bundle: ShopperBundle }) {
  return (
    <div className="flex flex-wrap items-baseline gap-3">
      <span className="text-3xl font-black text-[var(--storefront-accent)] tabular-nums">
        {t("bundles.unitPrice", { price: formatIqd.format(bundle.priceIqd) })}
      </span>
      <span className="text-sm text-[var(--storefront-muted)] line-through tabular-nums">
        {t("bundles.unitPrice", { price: formatIqd.format(bundle.listTotalIqd) })}
      </span>
      <span
        data-testid="bundle-page-saving"
        className="rounded-full bg-[var(--storefront-accent-soft)] px-3 py-1 text-xs font-black text-codiq-accent-on-soft"
      >
        {t("bundles.page.save", { saving: formatIqd.format(bundle.savingIqd) })}
      </span>
    </div>
  );
}

const held = (cart: Cart, variantId: string) =>
  cart.items.find((line) => line.variantId === variantId)?.quantity ?? 0;

/**
 * Puts the bundle's products in the shopper's own cart, then opens the cart. ق-483: a press that
 * stops half way is finished by the next one. What was in the cart before the first press is kept,
 * so the next adds only what has not gone in.
 */
function useAddBundle(storeSlug: string) {
  const { setCart } = useStorefront();
  const [, navigate] = useLocation();
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const before = useRef<Cart | null>(null);
  async function addAll(target: ShopperBundle) {
    setBusy(true);
    setFailure(null);
    try {
      let { cart } = await storefrontApi.cart(storeSlug);
      const start = (before.current ??= cart);
      for (const { productId, variantId, quantity } of target.items) {
        const added = Math.max(0, held(cart, variantId) - held(start, variantId));
        if (added >= quantity) continue;
        const missing = quantity - added;
        ({ cart } = await storefrontApi.addCartItem(storeSlug, productId, missing, variantId));
        setCart(cart);
      }
      before.current = null;
      notifyDone(t("bundles.page.added"));
      navigate(`/store/${storeSlug}/cart`);
    } catch (caught) {
      setFailure(errorMessage(caught));
    } finally {
      setBusy(false);
    }
  }
  return { busy, failure, addAll };
}

export default function StorefrontBundlePage() {
  const { storeSlug, bundleId } = useParams<{ storeSlug: string; bundleId: string }>();
  const [, navigate] = useLocation();
  const { bundle, error, retry } = useBundle(storeSlug, bundleId);
  const { busy, failure, addAll } = useAddBundle(storeSlug);
  usePageName(bundle?.name);
  if (error && !error.gone) return <ErrorState message={error.message} retry={retry} />;
  if (error)
    return (
      <ErrorState
        message={t("bundles.page.missing")}
        retry={() => navigate(`/store/${storeSlug}/products`)}
      />
    );
  if (!bundle) return <LoadingState label={t("bundles.page.loading")} />;
  const ready = bundle.items.every((item) => item.isAvailable);
  return (
    <article className="mx-auto max-w-3xl space-y-6 rounded-[26px] border border-[var(--storefront-border)] bg-[var(--storefront-surface)] p-5 sm:p-8">
      <header className="space-y-3">
        <span className="inline-flex items-center gap-1 rounded-full bg-[var(--storefront-accent-soft)] px-3 py-1 text-xs font-black text-codiq-accent-on-soft">
          <Boxes className="h-3.5 w-3.5" />
          {t("bundles.page.badge")}
        </span>
        <h1 className="text-2xl font-black text-[var(--storefront-text)]">{bundle.name}</h1>
        {bundle.description ? (
          <p className="whitespace-pre-line text-sm leading-7 text-[var(--storefront-muted)]">
            {bundle.description}
          </p>
        ) : null}
        <PriceBlock bundle={bundle} />
      </header>
      <section>
        <h2 className="mb-2 font-black text-[var(--storefront-text)]">
          {t("bundles.page.contains")}
        </h2>
        <BundleItems slug={storeSlug} bundle={bundle} />
      </section>
      <Notice tone="danger">{failure}</Notice>
      <Button
        type="button"
        data-testid="bundle-page-add"
        disabled={!ready || busy}
        onClick={() => void addAll(bundle)}
        className="h-12 w-full bg-[var(--storefront-accent)] font-black hover:bg-[var(--storefront-accent-hover)]"
      >
        <ShoppingBag className="ml-2 h-4 w-4" />
        {busy ? t("bundles.page.adding") : t("bundles.page.add")}
      </Button>
    </article>
  );
}
