/** ق-379 — the large white card a dashboard screen stands on. `className` places or widens it. */
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

const LOOK = [
  "rounded-[26px] border border-codiq-surface bg-codiq-surface p-7",
  "shadow-[0_16px_44px_rgba(31,55,98,0.055)] sm:p-9",
].join(" ");

export function PanelCard(props: { children: ReactNode; className?: string; testId?: string }) {
  return (
    <div className={cn(LOOK, props.className)} data-testid={props.testId}>
      {props.children}
    </div>
  );
}
