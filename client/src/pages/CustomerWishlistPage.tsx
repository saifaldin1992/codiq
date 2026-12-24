/**
 * CD-2 «قائمة رغباتي» — the shopper's saved variants.
 *
 * Two states live on every row and they are not the same thing: the item is
 * SAVED, and separately the shopper has asked to be PAGED when it returns.
 * Saving is private and costs nothing; asking to be paged is consent to be
 * mailed. The screen keeps them apart so a heart never quietly signs anyone up.
 *
 * And the alert is honest about being one-shot: once it is sent the request is
 * spent, and the row says so rather than letting him assume a standing watch.
 */
import { useOwnList } from "@/components/storefront/use-own-list";
import { SignInFirst } from "@/components/storefront/sign-in-first";
import { useCallback } from "react";
import { LoadMoreButton } from "@/components/LoadMoreButton";
import { Link } from "wouter";
import { BellRing, Heart, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Notice } from "@/components/ui/notice";
import { useStorefront } from "@/components/StorefrontProvider";
import { storefrontApi } from "@/lib/storefront-api";
import type { WishlistItem } from "@/lib/storefront-rows";
import { iqd, numberFormat as number } from "@/lib/locale";
import { LoadingLine } from "@/components/ui/loading-line";

export default function CustomerWishlistPage() {
  const { slug, customer, loading } = useStorefront();
  // 20-2: a keyset page — what was saved months ago was out of reach before.
  const read = useCallback(
    async (cursor?: string) => {
      const { items: rows, nextCursor } = await storefrontApi.wishlist(slug, cursor);
      return { rows, nextCursor };
    },
    [slug]
  );
  const list = useOwnList(read, Boolean(customer), "تعذر تحميل قائمتك.");
  const { rows: items, nextCursor, loadingMore, failure, busyId, load, act } = list;
  const remove = (item: WishlistItem) =>
    act(
      item.variantId,
      () => storefrontApi.removeFromWishlist(slug, item.variantId),
      "تعذر الحذف."
    );
  const setNotify = (item: WishlistItem, notifyOnRestock: boolean) =>
    act(
      item.variantId,
      () => storefrontApi.addToWishlist(slug, { variantId: item.variantId, notifyOnRestock }),
      "تعذر الحفظ."
    );

  if (loading)
    return (
      <LoadingLine className="text-[var(--storefront-muted)]">لحظة…</LoadingLine>
    );
  if (!customer)
    return (
      <SignInFirst
        storeSlug={slug}
        title="قائمة رغباتي"
        why="سجّل الدخول لترى ما حفظته."
      />
    );

  return (
    <section className="space-y-4">
      <h1 className="flex items-center gap-2 text-lg font-black text-[var(--storefront-text)]">
        <Heart className="h-5 w-5" /> قائمة رغباتي
      </h1>
      <Notice tone="danger">{failure}</Notice>
      {!items ? (
        <LoadingLine className="text-[var(--storefront-muted)]" />
      ) : null}
      {items && items.length === 0 ? (
        <p className="rounded-2xl bg-[var(--storefront-surface)] px-4 py-6 text-center text-sm text-[var(--storefront-muted)]">
          قائمتك فارغة. اضغط ♥ على أي منتج لحفظه هنا.
        </p>
      ) : null}

      <ul className="space-y-2">
        {(items ?? []).map((item) => (
          <li key={item.id} className="rounded-2xl bg-[var(--storefront-surface)] px-4 py-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0">
                <Link
                  href={`/store/${slug}/products/${item.productId}`}
                  className="truncate text-sm font-bold text-[var(--storefront-text)] hover:underline"
                >
                  {item.productName}
                  {item.variantName ? (
                    <span className="text-[var(--storefront-muted)]"> — {item.variantName}</span>
                  ) : null}
                </Link>
                <p className="mt-0.5 text-xs text-[var(--storefront-muted)]">
                  {iqd(item.priceIqd)}
                  {item.listPriceIqd ? (
                    <span className="mr-1.5 line-through">{number.format(item.listPriceIqd)}</span>
                  ) : null}{" "}
                  ·{" "}
                  {item.inStock ? (
                    <span className="font-bold text-codiq-success">متوفر</span>
                  ) : (
                    <span className="font-bold text-codiq-danger">غير متوفر حالياً</span>
                  )}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <Button
                  size="sm"
                  variant="ghost"
                  disabled={busyId === item.variantId}
                  onClick={() => void remove(item)}
                  className="text-codiq-text-secondary"
                  aria-label={`احذف ${item.productName} من قائمتي`}
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>
            </div>

            {/* The alert only makes sense while the shelf is empty. Offering it on
                something in stock would be offering to tell him what he can see. */}
            {!item.inStock ? (
              <label className="mt-2 flex items-center gap-2 border-t border-[var(--storefront-border)] pt-2 text-[13px] font-semibold text-[var(--storefront-text)]">
                <input
                  type="checkbox"
                  className="h-4 w-4 accent-[var(--storefront-accent)]"
                  checked={item.notifyOnRestock}
                  disabled={busyId === item.variantId}
                  onChange={(event) => void setNotify(item, event.target.checked)}
                />
                <BellRing className="h-4 w-4 text-[var(--storefront-accent)]" aria-hidden="true" />
                نبّهني عند التوفر
                <span className="text-[11px] font-normal text-[var(--storefront-muted)]">
                  — رسالة واحدة، ثم يُغلق الطلب
                </span>
              </label>
            ) : null}
          </li>
        ))}
      </ul>
      <LoadMoreButton
        tone="storefront"
        cursor={nextCursor}
        busy={loadingMore}
        onLoad={(cursor) => void load(cursor)}
        testId="wishlist-more"
      />
    </section>
  );
}
