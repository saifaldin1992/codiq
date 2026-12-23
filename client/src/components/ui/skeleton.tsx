/**
 * Video tip #1 — content that is loading shows its SHAPE, not a spinner: the page does not jump
 * when the data lands, and the wait reads shorter. `LoadingSkeleton` is the one way a screen says
 * «this part is still coming»; ui:guard refuses a content-sized spinner. A spinner stays only
 * inside an action (a button that is sending), at h-4 or smaller.
 *
 * The label is read by screen readers only (role=status); the pulse stops for anyone who asked
 * their system for reduced motion.
 */
import { t } from "@/i18n";
import { NotArrived } from "@/components/ui/loading-line";
import { useNothingComing } from "@/lib/connection";
import { cn } from "@/lib/utils";

export function Skeleton({ className }: { className?: string }) {
  return (
    <span
      aria-hidden
      className={cn(
        "block rounded-xl bg-[var(--storefront-border,var(--codiq-border))] motion-safe:animate-pulse",
        className
      )}
    />
  );
}

type Shape = "lines" | "rows" | "cards" | "line";

const PIECE: Record<Shape, (index: number) => string> = {
  lines: (index) => (index === 0 ? "h-4 w-2/5" : index % 2 ? "h-3 w-full" : "h-3 w-4/5"),
  rows: () => "h-12 w-full",
  cards: () => "h-28 w-full",
  line: () => "h-4 w-40 max-w-full",
};

const LAYOUT: Record<Shape, string> = {
  lines: "space-y-3",
  rows: "space-y-2",
  cards: "grid gap-3 sm:grid-cols-2 lg:grid-cols-3",
  line: "",
};

export function LoadingSkeleton({
  label = t("loading.list"),
  shape = "rows",
  count = 3,
  boxed = false,
  className,
}: {
  label?: string;
  shape?: Shape;
  count?: number;
  /** Drawn on the dashboard's card surface, where a list would sit. */
  boxed?: boolean;
  className?: string;
}) {
  if (useNothingComing()) return <NotArrived />;
  const pieces = shape === "line" ? 1 : count;
  return (
    <div
      role="status"
      aria-busy="true"
      aria-live="polite"
      data-testid="loading-skeleton"
      className={cn(LAYOUT[shape], boxed && "rounded-[24px] bg-codiq-surface p-7", className)}
    >
      <span className="sr-only">{label}</span>
      {Array.from({ length: pieces }, (_, index) => (
        <Skeleton key={index} className={PIECE[shape](index)} />
      ))}
    </div>
  );
}

/**
 * Video tip #31: while a page's code is still coming. Hidden for its first 300 ms (`cq-delayed`)
 * so a fast connection never flashes it, which is why the fallback used to be null; on a slow
 * phone that null was seconds of white. Its words are in the system font: text in Rubik or Inter
 * makes the browser fetch both web fonts there and then, and on slow 3G those ~90 KB shared the
 * line with the page's own code and made the market 1.5 s later (measured).
 */
export function RouteLoading() {
  return (
    <LoadingSkeleton
      label={t("loading.page")}
      shape="lines"
      count={4}
      className="cq-delayed mx-auto max-w-2xl px-4 py-8 font-[system-ui]"
    />
  );
}
