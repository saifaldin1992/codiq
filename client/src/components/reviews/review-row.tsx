/**
 * One review. A HIDDEN one stays, without its text (and photos, س-6) and with its score: a
 * vanished row makes the count above disagree with the screen, and the platform promises the
 * merchant can hide words but not scores.
 */
import { ShieldCheck } from "lucide-react";
import { askFirst } from "@/components/ui/confirm-dialog";
import { Button } from "@/components/ui/button";
import { arProductReviews as words } from "@/i18n/ar-product-reviews";
import { LOCALE } from "@/lib/locale";
import { ReviewPhotos } from "./review-photos";
import { Stars } from "./stars";
import type { Review } from "./use-product-reviews";

const day = (value: string) =>
  new Intl.DateTimeFormat(LOCALE, { year: "numeric", month: "long", day: "numeric" }).format(
    new Date(value)
  );

/** ق-175: it asks before withdrawing — a stray tap on a phone does not erase what he wrote. */
function Withdraw({ busy, onWithdraw }: { busy: boolean; onWithdraw: () => void }) {
  return (
    <Button
      type="button"
      size="sm"
      variant="ghost"
      disabled={busy}
      data-testid="review-withdraw"
      className="mt-2 h-8 text-[12px] font-bold text-[var(--storefront-muted)]"
      onClick={async () => (await askFirst("myReview")) && onWithdraw()}
    >
      {words.withdraw}
    </Button>
  );
}

export function ReviewRow(props: {
  slug: string;
  productId: string;
  review: Review;
  busy: boolean;
  load: () => Promise<void>;
  onWithdraw: (reviewId: string) => void;
}) {
  const { slug, productId, review, busy, load, onWithdraw } = props;
  return (
    <li className="rounded-2xl bg-[var(--storefront-surface)] px-4 py-3" data-testid="review-row">
      <div className="flex flex-wrap items-center gap-2">
        <Stars rating={review.rating} />
        <span className="text-sm font-bold text-[var(--storefront-text)]">{review.author}</span>
        {review.verifiedBuyer ? (
          <span className="flex items-center gap-1 rounded-full bg-[var(--storefront-accent-soft)] px-2 py-0.5 text-[11px] font-bold text-codiq-accent-on-soft">
            <ShieldCheck className="h-3 w-3" aria-hidden="true" /> {words.verified}
          </span>
        ) : null}
        <span className="text-[11px] text-[var(--storefront-muted)]">{day(review.createdAt)}</span>
      </div>
      {review.mine ? <Withdraw busy={busy} onWithdraw={() => onWithdraw(review.id)} /> : null}
      {review.hidden ? (
        <p className="mt-1.5 text-[13px] italic text-[var(--storefront-muted)]">{words.hidden}</p>
      ) : review.body ? (
        <p className="mt-1.5 text-[13px] leading-6 text-[var(--storefront-text)]">{review.body}</p>
      ) : null}
      <ReviewPhotos {...{ slug, productId, review, load }} />
    </li>
  );
}
