/**
 * ق-382 — the white card things stand on. It was written by hand in some 330 places, in 108
 * slightly different ways.
 *
 * `look` is a size, and an edge when it is not the size's own: `look="sm line"`.
 *   sm  a row, or a box inside a card      raised
 *   md  a card in the market               soft
 *   lg  a section of a page (the default)  raised
 *   xl  the large card a dashboard screen stands on, with a deeper shadow
 * Edges: `raised` a line and a shadow, `line` the line alone, `soft` the shadow alone.
 *
 * By day a card has no line, unless it stands on another surface; at night it always has one
 * (ق-485, `--codiq-card-line` in index.css). `data-surface` is what tells the cards inside it.
 *
 * `as` names the tag when it is not a `div`. `className` places the card, spaces what is in it, or
 * recolours its line.
 */
import type { ComponentPropsWithRef, ElementType } from "react";
import { cn } from "@/lib/utils";

const SIZES = {
  sm: "rounded-2xl px-4 py-3",
  md: "rounded-[24px] p-4",
  lg: "rounded-[24px] p-5",
  xl: "rounded-[26px] p-6 sm:p-8",
};
const EDGES = {
  raised: "border border-codiq-card-line shadow-sm",
  line: "border border-codiq-card-line",
  soft: "shadow-sm ring-1 ring-codiq-card-line",
};
const OWN_EDGE = {
  sm: EDGES.raised,
  md: EDGES.soft,
  lg: EDGES.raised,
  xl: "ring-1 ring-codiq-card-line shadow-[0_16px_44px_color-mix(in_srgb,var(--codiq-shade)_5.5%,transparent)]",
};

type Size = keyof typeof SIZES;
type Props<T extends ElementType> = {
  as?: T;
  look?: Size | `${Size} ${keyof typeof EDGES}`;
} & Omit<ComponentPropsWithRef<T>, "as" | "look">;

export function Card<T extends ElementType = "div">(props: Props<T>) {
  const { as, look = "lg", className, ...rest } = props;
  const [size, edge] = look.split(" ") as [Size, keyof typeof EDGES | undefined];
  const Tag: ElementType = as ?? "div";
  const drawn = edge ? EDGES[edge] : OWN_EDGE[size];
  return (
    <Tag
      data-surface=""
      className={cn("bg-codiq-surface", SIZES[size], drawn, className)}
      {...rest}
    />
  );
}
