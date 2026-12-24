/** ق-381 — the soft square an icon stands on, beside a card's title or over an empty screen. */
import { cn } from "@/lib/utils";
import type { SectionIcon } from "./section-icon";

const TONES = {
  accent: "bg-codiq-accent-soft text-codiq-accent-on-soft",
  neutral: "bg-codiq-neutral-soft text-codiq-text-secondary",
  success: "bg-codiq-success-soft text-codiq-success",
  warning: "bg-codiq-warning-soft text-codiq-warning",
  danger: "bg-codiq-danger-soft text-codiq-danger-on-soft",
  surface: "bg-codiq-surface text-codiq-accent shadow-sm",
  solid: "bg-codiq-accent text-codiq-on-fill",
};
const SIZES = {
  sm: { tile: "h-9 w-9 rounded-xl", icon: "h-4 w-4" },
  md: { tile: "h-11 w-11 rounded-2xl", icon: "h-5 w-5" },
  lg: { tile: "h-14 w-14 rounded-2xl", icon: "h-6 w-6" },
};

export function IconTile(props: {
  icon: SectionIcon;
  tone?: keyof typeof TONES;
  size?: keyof typeof SIZES;
  /** Places it, or makes it round (`rounded-full`, the market's way). */
  className?: string;
}) {
  const { icon: Icon, tone = "accent", size = "md" } = props;
  const look = SIZES[size];
  return (
    <span
      className={cn("grid shrink-0 place-items-center", look.tile, TONES[tone], props.className)}
    >
      <Icon className={look.icon} aria-hidden="true" />
    </span>
  );
}
