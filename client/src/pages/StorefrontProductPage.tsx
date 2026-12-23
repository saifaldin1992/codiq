/**
 * ق-203 — the product page: breadcrumb, gallery, name, stars, price (and ك-4's countdown), stock,
 * variants, quantity, add/buy now, details, bought-together, «قد تعجبك» and the reviews.
 */
import { Crumbs } from "@/components/storefront/crumbs";
import { BoughtTogether } from "@/components/BoughtTogether";
import { WishlistButton } from "@/components/WishlistButton";
import { ProductReviews, Stars } from "@/components/ProductReviews";
import { useEffect, useMemo, useState } from "react";
import { useLocation, useParams } from "wouter";
import { Minus, Plus } from "lucide-react";
import { ProductActions } from "@/components/storefront/landing/actions";
import { Button } from "@/components/ui/button";
import { useStorefront } from "@/components/StorefrontProvider";
import { isNewProduct, BeforePrice } from "@/components/ProductCard";
import { ErrorState, LoadingState } from "@/components/StorefrontStates";
import { StorefrontVariantPicker } from "@/components/variants/storefront-picker";
import { ProductTaxonomy } from "@/components/storefront/product-taxonomy";
import { SaleCountdown } from "@/components/storefront/sale-countdown";
import { ProductBadges } from "@/components/storefront/product-badges";
import { RelatedRail } from "@/components/storefront/related-rail";
import { ProductDetails } from "@/components/storefront/product-details";
import { categoryPath } from "@/lib/category-tree";
import {
  errorMessage,
  formatIqd,
  ProductDetail,
  ProductVariantOption,
  storefrontApi,
} from "@/lib/storefront-api";
import { useLatestOnly } from "@/hooks/useLatestRequest";
import { trackAddToCart } from "@/lib/storefront-pixels";
import { numberFormat as number } from "@/lib/locale";
import { AvailabilityBadge } from "@/components/storefront/availability-badge";

// Phase 20A: the available default, else the first available, else the default (sold out).
function initialVariantId(variants: ProductVariantOption[]) {
  if (variants.length <= 1) return null;
  const picked =
    variants.find((variant) => variant.isDefault && variant.isAvailable) ??
    variants.find((variant) => variant.isAvailable) ??
    variants.find((variant) => variant.isDefault) ??
    variants[0];
  return picked?.id ?? null;
}

export default function StorefrontProductPage() {
  const { storeSlug, productId } = useParams<{ storeSlug: string; productId: string }>();
  const { setCart, setNotice, customer, categories } = useStorefront();
  const [, navigate] = useLocation();
  const [product, setProduct] = useState<ProductDetail | null>(null);
  const [selectedVariantId, setSelectedVariantId] = useState<string | null>(null);
  const [imageId, setImageId] = useState<string | null>(null);
  const [quantity, setQuantity] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<"cart" | "buy" | null>(null);
  const latest = useLatestOnly(); // product A's late answer must not paint product B's page
  async function load() {
    setLoading(true);
    setError(null);
    setQuantity(1);
    try {
      const data = await latest(storefrontApi.product(storeSlug, productId));
      setProduct(data.product);
      setSelectedVariantId(initialVariantId(data.product.variants ?? []));
      setImageId(data.product.images[0]?.id ?? null);
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setLoading(false);
    }
  }
  useEffect(() => {
    void load();
  }, [storeSlug, productId]); // eslint-disable-line react-hooks/exhaustive-deps
  /** ق-464: the product again under a form half filled in; without an answer the page stays. */
  const refreshPrice = () =>
    latest(storefrontApi.product(storeSlug, productId, { cache: "reload" })).then(
      (data) => setProduct(data.product),
      () => undefined
    );
  const variants = useMemo(() => product?.variants ?? [], [product]);
  // One variant: no picker; a lone non-default one is sent explicitly (legacy needs a default).
  const selectedVariant =
    variants.length > 1
      ? (variants.find((variant) => variant.id === selectedVariantId) ?? null)
      : variants[0] && !variants[0].isDefault
        ? variants[0]
        : null;
  const priced = selectedVariant ?? (variants.length === 1 ? variants[0] : null);
  // ق-203: options render for a SINGLE-variant product too (a perfume's مقدمة/قلب/قاعدة).
  const optionRows = useMemo(
    () =>
      Object.entries(
        ((selectedVariant ?? variants[0])?.options as Record<string, unknown> | undefined) ?? {}
      ).filter(([, value]) => value !== null && value !== "" && value !== undefined),
    [selectedVariant, variants]
  );
  const crumbs = useMemo(
    () => categoryPath(categories, product?.category?.id),
    [categories, product]
  );

  async function addToCart(): Promise<boolean> {
    if (!product) return false;
    try {
      const data = await storefrontApi.addCartItem(
        storeSlug,
        product.id,
        quantity,
        selectedVariant?.id
      );
      setCart(data.cart);
      trackAddToCart((priced?.priceIqd ?? product.priceIqd) * quantity);
      return true;
    } catch (caught) {
      setNotice(errorMessage(caught));
      return false;
    }
  }
  async function add() {
    setBusy("cart");
    try {
      if (await addToCart()) setNotice("تمت إضافة المنتج إلى السلة.");
    } finally {
      setBusy(null);
    }
  }
  // «اشتري الآن»: the same add, then checkout (which picks guest, sign-in or saved address).
  async function buyNow() {
    setBusy("buy");
    try {
      if (await addToCart()) navigate(`/store/${storeSlug}/checkout`);
    } finally {
      setBusy(null);
    }
  }

  if (loading) return <LoadingState label="جارٍ تحميل المنتج…" />;
  if (error || !product)
    return <ErrorState message={error ?? "المنتج غير متاح."} retry={() => void load()} />;
  const shown = product.images.find((image) => image.id === imageId) ?? product.images[0];
  const displayPriceIqd = priced?.priceIqd ?? product.priceIqd;
  const available = selectedVariant ? selectedVariant.isAvailable : product.isAvailable;
  const rating = product.rating ?? { average: null, count: 0 };
  const attributes = product.attributes ?? [];

  return (
    <>
      <section className="space-y-5">
        <Crumbs storeSlug={storeSlug} categories={crumbs} here={product.name} />
        <div className="grid gap-7 rounded-[30px] border border-[var(--storefront-border)] bg-[var(--storefront-surface)] p-4 shadow-[0_16px_40px_rgba(30,45,69,.06)] md:grid-cols-2 md:p-7">
          <div className="space-y-3">
            <div className="relative aspect-square overflow-hidden rounded-[22px] bg-[var(--storefront-accent-soft)]">
              {shown ? (
                <img loading="eager"
                  src={storefrontApi.imageUrl(storeSlug, product.id, shown.id, "full")}
                  alt={product.name}
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="grid h-full place-items-center text-sm font-bold text-[var(--storefront-muted)]">
                  لا توجد صورة
                </div>
              )}
              {isNewProduct(product) ? (
                <span className="absolute right-3 top-3 rounded-full bg-[var(--storefront-accent)] px-3 py-1 text-xs font-bold text-codiq-on-fill shadow">
                  جديد
                </span>
              ) : null}
            </div>
            {product.images.length > 1 ? (
              <ul className="flex gap-2 overflow-auto" aria-label="صور المنتج">
                {product.images.map((image) => (
                  <li key={image.id}>
                    <button
                      type="button"
                      aria-pressed={image.id === shown?.id}
                      onClick={() => setImageId(image.id)}
                      className={`block h-16 w-16 overflow-hidden rounded-xl border-2 ${image.id === shown?.id ? "border-[var(--storefront-accent)]" : "border-transparent"}`}
                    >
                      <img loading="lazy"
                        src={storefrontApi.imageUrl(storeSlug, product.id, image.id, "thumb")}
                        alt=""
                        className="h-full w-full object-cover"
                      />
                    </button>
                  </li>
                ))}
              </ul>
            ) : null}
          </div>
          <div className="flex flex-col justify-center">
            <ProductTaxonomy
              storeSlug={storeSlug}
              category={product.category}
              brand={product.brand}
            />
            <h1 className="mt-2 text-2xl font-black text-[var(--storefront-text)] sm:text-3xl">
              {product.name}
            </h1>
            <div
              className="mt-2 flex items-center gap-2 text-xs text-[var(--storefront-muted)]"
              data-testid="product-rating"
            >
              <Stars
                rating={Math.round(rating.average ?? 0)}
                label={rating.average === null ? "لا تقييمات بعد" : `${rating.average} من 5`}
              />
              <span>
                {rating.count ? `(${number.format(rating.count)} تقييم)` : "لا تقييمات بعد"}
              </span>
            </div>
            <ProductBadges {...product} />
            <p
              data-testid="product-price"
              className="mt-4 text-3xl font-black tabular-nums text-[var(--storefront-accent)]"
            >
              {formatIqd.format(displayPriceIqd)} <span className="text-sm">د.ع</span>
              <BeforePrice {...product} {...priced} priceIqd={displayPriceIqd} />
            </p>
            <SaleCountdown endsAt={product.saleEndsAt} />
            <AvailabilityBadge available={available} />
            {product.requiresPrescription ? (
              <p className="mt-3 rounded-2xl bg-codiq-highlight-soft p-3 text-xs leading-6 text-codiq-highlight-strong">
                هذا المنتج يتطلب وصفة طبية: بعد إنشاء الطلب سيُطلب منك رفع صورة الوصفة من صفحة
                الطلب، ولن يبدأ المتجر بمعالجته قبل اعتمادها.
              </p>
            ) : null}
            {variants.length > 1 ? (
              <StorefrontVariantPicker
                variants={variants}
                selectedId={selectedVariantId}
                onSelect={setSelectedVariantId}
              />
            ) : null}
            <div className="mt-7 flex flex-wrap items-center gap-3">
              <div className="flex items-center rounded-xl border border-[var(--storefront-border)] bg-[var(--storefront-canvas)]">
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label="إنقاص الكمية"
                  disabled={quantity <= 1 || !available}
                  onClick={() => setQuantity((value) => value - 1)}
                >
                  <Minus className="h-4 w-4" />
                </Button>
                <span aria-live="polite" className="w-10 text-center font-black">
                  {quantity}
                </span>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label="زيادة الكمية"
                  disabled={quantity >= 99 || !available}
                  onClick={() => setQuantity((value) => value + 1)}
                >
                  <Plus className="h-4 w-4" />
                </Button>
              </div>
              <WishlistButton
                slug={storeSlug}
                productId={product.id}
                variantId={selectedVariant?.id ?? variants[0]?.id ?? null}
                inStock={available}
                signedIn={customer !== null}
              />
            </div>
            <ProductActions
              storeSlug={storeSlug}
              product={product}
              variantId={selectedVariant?.id ?? variants[0]?.id ?? null}
              quantity={quantity}
              unitPriceIqd={displayPriceIqd}
              available={available}
              busy={busy}
              signedIn={customer !== null}
              onAdd={() => void add()}
              onBuyNow={() => void buyNow()}
              onStale={() => void refreshPrice()}
            />
            <p className="mt-3 text-xs text-[var(--storefront-muted)]">
              يُحفظ السعر في السلة عند الإضافة ويجري التحقق النهائي عند تأكيد الطلب.
            </p>
          </div>
        </div>
        <ProductDetails
          description={product.description}
          attributes={attributes}
          optionRows={optionRows}
          optionTitle={selectedVariant?.name ?? variants[0]?.name}
        />
      </section>
      <div className="mt-8">
        <BoughtTogether slug={storeSlug} productId={product.id} />
      </div>
      <div className="mt-8">
        <RelatedRail slug={storeSlug} productId={product.id} />
      </div>
      <div className="mt-8">
        <ProductReviews slug={storeSlug} productId={product.id} signedIn={customer !== null} />
      </div>
    </>
  );
}
