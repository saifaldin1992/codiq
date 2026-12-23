/**
 * ق-377 — «جارٍ التحميل…» beside its small spinner. It was copied into 88 places, none of which
 * told a screen reader that anything was happening. `className` places it or sets its colour
 * (the storefront has its own muted). A whole panel or page loading is <LoadingSkeleton>.
 */
import type { ReactNode } from "react";
import { LoaderCircle } from "lucide-react";
import { t } from "@/i18n";
import { useNothingComing } from "@/lib/connection";
import { cn } from "@/lib/utils";

const MUTED = "text-sm text-codiq-text-muted";

/** What a loading line becomes when nothing is on its way any more (G-03). */
export function NotArrived({ className }: { className?: string }) {
  return (
    <p role="status" data-testid="not-arrived" className={cn(MUTED, className)}>
      {t("net.notArrived")}
    </p>
  );
}

export function LoadingLine(props: { children?: ReactNode; className?: string; testId?: string }) {
  if (useNothingComing()) return <NotArrived className={props.className} />;
  return (
    <p role="status" className={cn(MUTED, props.className)} data-testid={props.testId}>
      <LoaderCircle className="ml-1 inline h-4 w-4 animate-spin" aria-hidden="true" />{" "}
      {props.children ?? t("common.loading")}
    </p>
  );
}
