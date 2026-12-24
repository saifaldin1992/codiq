/**
 * The landing page — showcase. Split verbatim from Home.tsx (review batch 8, ت-٢);
 * Home.tsx re-exports what it always exported.
 */
import { useReveal, useCountUp, delayStyle, useInViewport } from "@/lib/landing-motion";
import { useState } from "react";
import { Pause, Play } from "lucide-react";
import { decimalMoney, liveDashboardMenus, money } from "./content";
import { Button } from "@/components/ui/button";

/**
 * One animated statistic. `value` is a verified fact; the counter only animates
 * how it arrives. Digits go through the same ar-IQ formatter the prices use, so
 * the page never mixes Arabic-Indic and Latin numerals, and the figure plus its
 * suffix share one `dir="ltr"` run so «١٪» reads in the right order.
 */
export function StatCounter({
  value,
  suffix,
  label,
  decimals = 0,
  delay,
}: {
  value: number | null;
  suffix?: string;
  label: string;
  decimals?: number;
  delay: number;
}) {
  const { ref, revealed } = useReveal<HTMLDivElement>();
  const animated = useCountUp(value ?? 0, revealed && value !== null);
  const formatter = decimals > 0 ? decimalMoney : money;
  return (
    <div
      ref={ref}
      data-revealed={revealed ? "true" : "false"}
      style={delayStyle(delay)}
      className="cq-reveal"
    >
      <p className="font-display text-3xl font-extrabold text-codiq-text sm:text-[2.35rem]">
        <span dir="ltr" className="inline-block tabular-nums">
          {value === null ? "—" : formatter.format(animated)}
          {suffix ? (
            <span className="font-display text-xl font-extrabold text-codiq-accent sm:text-2xl">
              {suffix}
            </span>
          ) : null}
        </span>
      </p>
      <p className="mt-1.5 text-[13px] font-semibold leading-6 text-codiq-text-secondary">
        {label}
      </p>
    </div>
  );
}

/**
 * The dashboard-menu marquee.
 *
 * WCAG 2.2.2 (level A): anything that moves automatically for more than five
 * seconds needs a mechanism to pause it. The only stop used to be `:hover`,
 * which is a mouse — a keyboard or touch visitor had no way to hold the strip
 * still and read it. This adds a real button with an Arabic accessible name and
 * `aria-pressed`, so it is reachable by Tab and announced as a toggle.
 *
 * It also stops paying for itself off screen: `useInViewport` flips
 * `data-cq-onscreen`, and index.css parks the animation while the block is out
 * of view, which matters on the low-end Android handsets this market runs.
 */
export function CapabilityMarquee() {
  const [playing, setPlaying] = useState(true);
  const { ref, visible } = useInViewport<HTMLDivElement>();
  const menus = liveDashboardMenus();
  return (
    <div className="mt-6">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <p className="text-[13px] font-semibold text-codiq-text-muted">
          قوائم تعمل اليوم في لوحة التاجر — مولّدة من مصدر التنقل نفسه:
        </p>
        <Button
          variant="outline"
          size="xs"
          type="button"
          data-testid="marquee-toggle"
          aria-pressed={!playing}
          onClick={() => setPlaying((current) => !current)}
        >
          {playing ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
          {playing ? "إيقاف الحركة" : "تشغيل الحركة"}
        </Button>
      </div>
      <div
        ref={ref}
        className="cq-marquee -mx-1"
        data-cq-playing={playing ? "true" : "false"}
        data-cq-onscreen={visible ? "true" : "false"}
      >
        <div className="cq-marquee__track py-1">
          {[0, 1].map((half) => (
            <div key={half} data-copy={half || undefined} aria-hidden={half ? "true" : undefined}>
              {menus.map((label) => (
                <span
                  key={label}
                  className="shrink-0 rounded-full border border-codiq-accent-soft bg-codiq-surface px-3.5 py-1.5 text-[12.5px] font-semibold whitespace-nowrap text-codiq-text-secondary"
                >
                  {label}
                </span>
              ))}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
