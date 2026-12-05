/**
 * The market's «عرض المزيد»: one button for every paged list, and — review 3, by the owner's call —
 * what a failed next page says. It used to say nothing: the button came back and a shopper could
 * not tell a failure from a page with nothing new. Now the reason is shown above the button, the
 * button offers «أعد المحاولة», and a retry that works clears both.
 */
import { LoaderCircle } from "lucide-react";

const SPIN = "ml-1 inline h-4 w-4 animate-spin";
const LOOK =
  "w-full rounded-full border border-[var(--codiq-border)] bg-[var(--codiq-surface)] py-2.5 text-sm font-bold text-[var(--codiq-accent)]";

interface PagedList {
  nextCursor: string | null;
  loadingMore: boolean;
  /** Why the last «عرض المزيد» failed; null when it did not. */
  moreFailure: string | null;
  loadMore: () => Promise<void>;
}

/** The failed page's reason, read out once by a screen reader. */
function MoreFailure({ text }: { text: string | null }) {
  if (!text) return null;
  return (
    <p role="alert" className="text-center text-xs font-bold text-[var(--codiq-danger)]">
      تعذّر تحميل المزيد — {text}
    </p>
  );
}

export function MoreButton({
  list,
  testId,
  className = LOOK,
}: {
  list: PagedList;
  testId?: string;
  className?: string;
}) {
  if (!list.nextCursor) return null;
  return (
    <div className="space-y-2">
      <MoreFailure text={list.moreFailure} />
      <button
        type="button"
        onClick={() => void list.loadMore()}
        disabled={list.loadingMore}
        className={className}
        data-testid={testId}
      >
        {list.loadingMore ? <LoaderCircle className={SPIN} /> : null}{" "}
        {list.moreFailure ? "أعد المحاولة" : "عرض المزيد"}
      </button>
    </div>
  );
}

/**
 * A feed that loads its next page on scroll (the reels): «جارٍ التحميل…» while it does, and when
 * it failed the reason and a retry — scrolling on would not ask again.
 */
export function MoreOnScroll({ list }: { list: PagedList }) {
  if (list.moreFailure) return <MoreButton list={list} />;
  if (!list.loadingMore) return null;
  return <p className="py-4 text-center text-xs text-[var(--codiq-text-muted)]">جارٍ التحميل…</p>;
}
