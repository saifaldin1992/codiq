/**
 * ق-483 — a product's reviews as its page reads them: the first page, the pages after it, and the
 * first page again once the shopper has written or withdrawn his. What was read stays on the
 * screen when the next read does not arrive.
 */
import { useCallback, useEffect, useState } from "react";
import { arProductReviews as words } from "@/i18n/ar-product-reviews";
import { storefrontApi } from "@/lib/storefront-api";

type Answer = Awaited<ReturnType<typeof storefrontApi.productReviews>>;
export type ReviewSummary = Answer["summary"];
export type Review = Answer["reviews"][number];

export function useProductReviews(slug: string, productId: string) {
  const [summary, setSummary] = useState<ReviewSummary | null>(null);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);

  const load = useCallback(
    async (cursor?: string) => {
      setLoadingMore(Boolean(cursor));
      try {
        const page = await storefrontApi.productReviews(slug, productId, cursor);
        setSummary(page.summary);
        setReviews((shown) => (cursor ? [...shown, ...page.reviews] : page.reviews));
        setNextCursor(page.nextCursor);
        setFailure(null);
      } catch (error) {
        setFailure(error instanceof Error ? error.message : words.loadFailed);
      } finally {
        setLoadingMore(false);
      }
    },
    [slug, productId]
  );
  useEffect(() => {
    void load();
  }, [load]);
  return { summary, reviews, nextCursor, loadingMore, failure, load };
}
