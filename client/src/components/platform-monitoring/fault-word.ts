/** ق-529 — what a fault is called wherever the owner reads it. */
import type { MessageKey } from "@/i18n/ar";
import type { FaultAbout } from "@/lib/platform-light";

/** What it is called; `.who` says who meets it, and `.say` is what the merchants would read. */
export const faultWord = ({ kind, part, step }: FaultAbout) =>
  `fault.${kind === "fault" ? (step ?? part) : kind}` as MessageKey;
