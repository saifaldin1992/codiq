/**
 * The landing page — showcase. Split verbatim from Home.tsx (review batch 8, ت-٢);
 * Home.tsx re-exports what it always exported.
 */
import { useReveal, useCountUp, delayStyle, useInViewport } from "@/lib/landing-motion";
import { useState } from "react";
import { Pause, Play } from "lucide-react";
import { decimalMoney, money, LIVE_DASHBOARD_MENUS } from "./content";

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
      <p className="text-3xl font-bold tracking-[-0.03em] text-[var(--codiq-text)] sm:text-[2.35rem]">
        <span dir="ltr" className="inline-block tabular-nums">
          {value === null ? "—" : formatter.format(animated)}
          {suffix ? (
            <span className="text-xl font-bold text-[var(--codiq-accent)] sm:text-2xl">
              {suffix}
            </span>
          ) : null}
        </span>
      </p>
      <p className="mt-1.5 text-[13px] font-semibold leading-6 text-[var(--codiq-text-secondary)]">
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
  return (
    <div className="mt-6">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <p className="text-[13px] font-semibold text-[var(--codiq-text-muted)]">
          قوائم تعمل اليوم في لوحة التاجر — مولّدة من مصدر التنقل نفسه:
        </p>
        <button
          type="button"
          data-testid="marquee-toggle"
          aria-pressed={!playing}
          onClick={() => setPlaying((current) => !current)}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-[var(--codiq-border-strong)] bg-[var(--codiq-surface)] px-3 py-1.5 text-[12px] font-bold text-[var(--codiq-text-secondary)] transition hover:border-[var(--codiq-border-strong)] hover:text-[var(--codiq-accent)]"
        >
          {playing ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
          {playing ? "إيقاف الحركة" : "تشغيل الحركة"}
        </button>
      </div>
      <div
        ref={ref}
        className="cq-marquee -mx-1"
        data-cq-playing={playing ? "true" : "false"}
        data-cq-onscreen={visible ? "true" : "false"}
      >
        <div className="cq-marquee__track py-1">
          {[...LIVE_DASHBOARD_MENUS, ...LIVE_DASHBOARD_MENUS].map((label, index) => (
            <span
              key={`${label}-${index}`}
              aria-hidden={index >= LIVE_DASHBOARD_MENUS.length ? "true" : undefined}
              className="shrink-0 rounded-full border border-[var(--codiq-accent-soft)] bg-[var(--codiq-surface)] px-3.5 py-1.5 text-[12.5px] font-semibold whitespace-nowrap text-[var(--codiq-text-secondary)]"
            >
              {label}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}
