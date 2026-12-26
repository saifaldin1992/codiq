/**
 * ق-203 — ONE product card for the storefront: the home rails, the catalog
 * grid and the category page all draw this. Its shape is the reference shop's
 * (image · «جديد» badge · name · price · add-to-cart) in Codiq's own colours.
 */
import { Link } from "wouter";
import { PackageX, Plus } from "lucide-react";
import { Button, buttonLook } from "@/components/ui/button";
import { StorefrontProduct, storefrontApi } from "@/lib/storefront-api";
import { ShownNumbers } from "@/components/storefront/shown-numbers";
import { priceLabel, discountOf, formatIqd } from "@/lib/price-label";

/** «جديد» is an age, not a flag: a fortnight, and it clears itself. */
const NEW_PRODUCT_DAYS = 14;
export function isNewProduct(
  product: Pick<StorefrontProduct, "createdAt">,
  now = Date.now()
): boolean {
  if (!product.createdAt) return false;
  const age = now - new Date(product.createdAt).valueOf();
  return age >= 0 && age < NEW_PRODUCT_DAYS * 24 * 60 * 60 * 1000;
}

/** ك-1, product page: the crossed «قبل» price and «-17%» beside the price. */
export function BeforePrice(props: {
  priceIqd: number;
  compareAtPriceIqd?: number | null;
  listPriceIqd?: number | null;
}) {
  const discount = discountOf(props);
  if (!discount) return null;
  return (
    <span
      data-testid="product-before-price"
      className="mr-3 inline-flex items-baseline gap-2 text-sm font-semibold"
    >
      <span className="tabular-nums text-[var(--storefront-muted)] line-through">
        {formatIqd.format(discount.beforeIqd)}
      </span>
      <span
        dir="ltr"
        className="rounded-full bg-codiq-danger px-2 py-0.5 text-xs text-codiq-on-fill"
      >
        -{discount.percentOff}%
      </span>
    </span>
  );
}

export function ProductCard({
  slug,
  product,
  adding,
  onAdd,
}: {
  slug: string;
  product: StorefrontProduct;
  adding: boolean;
  onAdd: (productId: string) => void;
}) {
  const fresh = isNewProduct(product);
  const discount = discountOf(product);
  return (
    <article
      data-testid="product-card"
      className="group flex h-full flex-col rounded-[22px] border border-[var(--storefront-border)] bg-[var(--storefront-surface)] p-3 shadow-[0_10px_28px_color-mix(in_srgb,var(--codiq-shade)_5%,transparent)] transition hover:shadow-[0_16px_36px_color-mix(in_srgb,var(--codiq-shade)_9%,transparent)]"
    >
      <Link href={`/store/${slug}/products/${product.id}`} className="block flex-1">
        <div className="relative aspect-square overflow-hidden rounded-[16px] bg-[var(--storefront-accent-soft)]">
          {product.image ? (
            <img
              loading="lazy"
              src={storefrontApi.imageUrl(slug, product.id, product.image.id)}
              alt={product.name}
              className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
            />
          ) : (
            <div className="grid h-full place-items-center text-xs font-bold text-[var(--storefront-muted)]">
              لا توجد صورة
            </div>
          )}
          {fresh ? (
            <span
              data-testid="product-new-badge"
              className="absolute right-2 top-2 rounded-full bg-[var(--storefront-accent)] px-2.5 py-1 text-[11px] font-bold text-codiq-on-fill shadow"
            >
              جديد
            </span>
          ) : null}
          {discount ? (
            <span
              data-testid="product-discount-badge"
              dir="ltr"
              className={`absolute left-2 rounded-full bg-codiq-danger px-2.5 py-1 text-[11px] font-bold text-codiq-on-fill shadow ${product.requiresPrescription ? "top-9" : "top-2"}`}
            >
              -{discount.percentOff}%
            </span>
          ) : null}
          {product.requiresPrescription ? (
            <span className="absolute left-2 top-2 rounded-full bg-codiq-highlight px-2.5 py-1 text-[11px] font-bold text-codiq-on-fill">
              بوصفة طبية
            </span>
          ) : null}
          {!product.isAvailable ? (
            <span className="absolute inset-x-2 bottom-2 inline-flex items-center justify-center gap-1 rounded-full bg-codiq-accent-strong py-1 text-[11px] font-bold text-codiq-on-fill">
              <PackageX className="h-3.5 w-3.5" />
              نفد المخزون
            </span>
          ) : null}
        </div>
        <h3 className="mt-3 line-clamp-2 min-h-[2.75rem] text-center text-sm font-bold leading-[1.4] text-[var(--storefront-text)]">
          {product.name}
        </h3>
        <p className="mt-1 text-center text-base font-black tabular-nums text-[var(--storefront-accent)]">
          {priceLabel(product)} <span className="text-xs font-bold">د.ع</span>
        </p>
        {discount ? (
          <p
            data-testid="product-before-price"
            className="text-center text-xs font-semibold tabular-nums text-[var(--storefront-muted)] line-through"
          >
            {formatIqd.format(discount.beforeIqd)}
          </p>
        ) : null}
        {product.isAvailable ? (
          <ShownNumbers
            productId={product.id}
            className="mt-1 text-center text-xs text-[var(--storefront-muted)]"
          />
        ) : null}
      </Link>
      {product.hasOptions && product.isAvailable ? (
        <Link
          href={`/store/${slug}/products/${product.id}`}
          data-testid="product-card-choose"
          className={buttonLook({
            className:
              "mt-3 w-full bg-[var(--storefront-accent)] font-bold hover:bg-[var(--storefront-accent-hover)]",
          })}
        >
          اختر الخيارات
        </Link>
      ) : (
        <Button
          type="button"
          disabled={adding || !product.isAvailable}
          onClick={() => onAdd(product.id)}
          className="mt-3 w-full bg-[var(--storefront-accent)] font-bold hover:bg-[var(--storefront-accent-hover)]"
        >
          <Plus className="ml-1.5 h-4 w-4" />
          {!product.isAvailable ? "نفد المخزون" : adding ? "جارٍ الإضافة…" : "أضف إلى السلة"}
        </Button>
      )}
    </article>
  );
}
