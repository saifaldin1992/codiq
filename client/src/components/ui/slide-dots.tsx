import { cn } from "@/lib/utils";

const DOT = "h-1.5 rounded-full transition-all";

/** Under a slider: one dot a slide, the shown one longer. What speaks is the slides and arrows. */
export function SlideDots({ count, at }: { count: number; at: number }) {
  return (
    <span className="flex justify-center gap-1.5" aria-hidden="true">
      {Array.from({ length: count }, (_, index) => (
        <span
          key={index}
          className={cn(DOT, index === at ? "w-5 bg-codiq-accent" : "w-1.5 bg-codiq-border-strong")}
        />
      ))}
    </span>
  );
}
