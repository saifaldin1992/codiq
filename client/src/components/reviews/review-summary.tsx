/** The rating at the head of a product's reviews: its average, and how many gave each star. */
import { arProductReviews as words } from "@/i18n/ar-product-reviews";
import { numberFormat as number } from "@/lib/locale";
import { Stars } from "./stars";
import type { ReviewSummary as Summary } from "./use-product-reviews";

function ScoreLine({ score, count, of }: { score: number; count: number; of: number }) {
  const share = of === 0 ? 0 : Math.round((count / of) * 100);
  return (
    <div className="flex items-center gap-2 text-[11px] text-[var(--storefront-muted)]">
      <span className="w-3 tabular-nums">{score}</span>
      <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-[var(--storefront-border)]">
        <span
          className="block h-full rounded-full bg-codiq-rating"
          style={{ width: `${share}%` }}
        />
      </span>
      <span className="w-6 tabular-nums">{number.format(count)}</span>
    </div>
  );
}

export function ReviewSummary({ summary }: { summary: Summary }) {
  if (summary.count === 0)
    return (
      <p className="rounded-2xl bg-[var(--storefront-surface)] px-4 py-5 text-sm text-[var(--storefront-muted)]">
        {words.none}
      </p>
    );
  return (
    <div className="flex flex-wrap items-center gap-4 rounded-2xl bg-[var(--storefront-surface)] px-4 py-3.5">
      <div>
        <p className="text-3xl font-black tabular-nums text-[var(--storefront-text)]">
          {number.format(summary.average ?? 0)}
        </p>
        <Stars
          rating={Math.round(summary.average ?? 0)}
          label={words.average.replace("{n}", String(summary.average))}
        />
      </div>
      <div className="min-w-[160px] flex-1 space-y-1">
        {[5, 4, 3, 2, 1].map((score) => (
          <ScoreLine
            key={score}
            score={score}
            count={summary.distribution[String(score)] ?? 0}
            of={summary.count}
          />
        ))}
      </div>
      <p className="w-full text-[11px] text-[var(--storefront-muted)]">
        {words.count.replace("{n}", number.format(summary.count))}
        {/* Stated, never subtracted quietly: the score of a hidden review is
            still inside the average above. */}
        {summary.hiddenCount > 0
          ? ` · ${words.hiddenCount.replace("{n}", number.format(summary.hiddenCount))}`
          : null}
      </p>
    </div>
  );
}
