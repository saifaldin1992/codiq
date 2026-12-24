/**
 * ق-453 (4), ق-485: a section's icon is filled, from Phosphor. The pictures stay out of the code:
 * they are one file the browser fetches once, written by `node tools/section-icons.mjs` from the
 * names listed here. A button's own small icon stays the outline one (lucide).
 */
import type { ComponentType } from "react";
import sprite from "@/assets/section-icons.svg?no-inline";

type SectionIconName =
  | "basket"
  | "bell"
  | "cash-register"
  | "chart-bar"
  | "chat-circle-dots"
  | "clock-counter-clockwise"
  | "crown"
  | "devices"
  | "gear-six"
  | "heartbeat"
  | "house"
  | "identification-badge"
  | "lock-key"
  | "megaphone"
  | "package"
  | "palette"
  | "power"
  | "receipt"
  | "shield-check"
  | "shopping-bag"
  | "sparkle"
  | "squares-four"
  | "stack"
  | "storefront"
  | "trash"
  | "truck"
  | "user"
  | "user-circle"
  | "user-plus"
  | "users-three"
  | "wallet"
  | "warning-octagon";

/** What a menu, a tab or a tile draws: a section's icon here, or a lucide one. */
export type SectionIcon = ComponentType<{
  className?: string;
  strokeWidth?: string | number;
  "aria-hidden"?: "true";
}>;

export function sectionIcon(name: SectionIconName): SectionIcon {
  return function Drawn({ className }) {
    return (
      <svg viewBox="0 0 256 256" fill="currentColor" aria-hidden className={className}>
        <use href={`${sprite}#${name}`} />
      </svg>
    );
  };
}
