/**
 * ق-381 — the small rounded label that says what something is: a status, a count, a mark. It was
 * written by hand in some 150 places, in 115 slightly different ways.
 *
 * `tone` names the meaning. A table that already holds its own colours passes them in `className`
 * and leaves `tone` out. `className` otherwise only places the badge (margins, order).
 */
import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

const TONES = {
  accent: "bg-codiq-accent-soft text-codiq-accent-on-soft",
  neutral: "bg-codiq-neutral-soft text-codiq-text-secondary",
  success: "bg-codiq-success-soft text-codiq-success",
  warning: "bg-codiq-warning-soft text-codiq-warning",
  danger: "bg-codiq-danger-soft text-codiq-danger-on-soft",
};
const SIZES = {
  sm: "px-2 py-0.5 text-[11px]",
  md: "px-2.5 py-1 text-[11px]",
  lg: "px-3 py-1.5 text-xs",
};
const SHAPE = "inline-flex w-fit shrink-0 items-center gap-1 rounded-full font-bold";

export function Badge({
  tone,
  size = "md",
  className,
  ...rest
}: ComponentProps<"span"> & { tone?: keyof typeof TONES; size?: keyof typeof SIZES }) {
  return <span className={cn(SHAPE, SIZES[size], tone && TONES[tone], className)} {...rest} />;
}
