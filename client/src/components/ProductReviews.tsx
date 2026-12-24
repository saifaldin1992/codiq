/**
 * CD-2 — the reviews a shopper reads before buying, and the one he may write. Reading needs no
 * account: a rating you must sign in to see is a rating that does not do its job.
 */
import { useState } from "react";
import { LoadMoreButton } from "@/components/LoadMoreButton";
import { ReviewForm } from "@/components/reviews/review-form";
import { ReviewRow } from "@/components/reviews/review-row";
import { ReviewSummary } from "@/components/reviews/review-summary";
import { useProductReviews } from "@/components/reviews/use-product-reviews";
import { Button } from "@/components/ui/button";
import { LoadingLine } from "@/components/ui/loading-line";
import { Notice } from "@/components/ui/notice";
import { arProductReviews as words } from "@/i18n/ar-product-reviews";
import { storefrontApi } from "@/lib/storefront-api";

/** Writing and withdrawing: each says how it went, and the list is read again after it. */
function useMyReview(slug: string, productId: string, load: () => Promise<void>) {
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  async function act(work: () => Promise<unknown>, done: string, refused: string) {
    setBusy(true);
    setNotice(null);
    try {
      await work();
      setNotice(done);
      await load();
      return true;
    } catch (error) {
      // The purchase refusal is the one a shopper will actually meet, and the server's wording
      // already explains it: a generic message here would replace an answer with an apology.
      setNotice(error instanceof Error ? error.message : refused);
      return false;
    } finally {
      setBusy(false);
    }
  }
  return {
    busy,
    notice,
    send: (draft: { rating: number; body?: string }) =>
      act(() => storefrontApi.writeReview(slug, productId, draft), words.sent, words.sendFailed),
    withdraw: (reviewId: string) =>
      act(() => storefrontApi.deleteReview(slug, reviewId), words.withdrawn, words.withdrawFailed),
  };
}

export function ProductReviews(props: { slug: string; productId: string; signedIn: boolean }) {
  const { slug, productId, signedIn } = props;
  const list = useProductReviews(slug, productId);
  const { summary, reviews, failure, load } = list;
  const mine = useMyReview(slug, productId, load);
  return (
    <section className="space-y-4" aria-labelledby="reviews-heading" data-testid="product-reviews">
      <h2 id="reviews-heading" className="text-lg font-black text-[var(--storefront-text)]">
        {words.title}
      </h2>
      {summary ? <ReviewSummary summary={summary} /> : null}
      {!summary && !failure ? (
        <LoadingLine className="text-[var(--storefront-muted)]">{words.loading}</LoadingLine>
      ) : null}
      <ul className="space-y-2.5">
        {reviews.map((review) => (
          <ReviewRow
            key={review.id}
            {...{ slug, productId, review, load }}
            busy={mine.busy}
            onWithdraw={(id) => void mine.withdraw(id)}
          />
        ))}
      </ul>
      <Notice tone="danger">{failure}</Notice>
      {failure && !summary ? (
        <Button type="button" variant="outline" onClick={() => void load()}>
          {words.retry}
        </Button>
      ) : null}
      <LoadMoreButton
        tone="storefront"
        cursor={list.nextCursor}
        busy={list.loadingMore}
        onLoad={(cursor) => void load(cursor)}
        testId="reviews-more"
      />
      {signedIn ? (
        <ReviewForm busy={mine.busy} notice={mine.notice} onSend={mine.send} />
      ) : (
        <p className="rounded-2xl bg-[var(--storefront-surface)] px-4 py-3 text-[13px] text-[var(--storefront-muted)]">
          {words.signIn}
        </p>
      )}
    </section>
  );
}
