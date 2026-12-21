/** ق-379 — the small accent line that names a section, with its icon: one look in every panel. */
import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

const LOOK = "flex items-center gap-2 text-xs font-bold tracking-wide text-codiq-accent";

export function SectionLabel(props: {
  icon?: LucideIcon;
  children: ReactNode;
  className?: string;
  testId?: string;
}) {
  const Icon = props.icon;
  return (
    <p className={cn(LOOK, props.className)} data-testid={props.testId}>
      {Icon ? <Icon className="h-4 w-4" aria-hidden="true" /> : null} {props.children}
    </p>
  );
}
