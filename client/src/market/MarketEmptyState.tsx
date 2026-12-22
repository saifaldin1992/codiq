import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { IconTile } from "@/components/ui/icon-tile";

/**
 * The one empty/placeholder block every market page uses, so «nothing here yet» looks the same
 * everywhere.
 */
export function MarketEmptyState({
  icon: Icon,
  title,
  body,
  action,
  testId,
}: {
  icon: LucideIcon;
  title: string;
  body?: string;
  action?: ReactNode;
  testId?: string;
}) {
  return (
    <div
      className="flex flex-col items-center gap-3 rounded-[28px] bg-codiq-surface px-6 py-12 text-center shadow-sm"
      data-testid={testId}
    >
      <IconTile icon={Icon} size="lg" className="rounded-full" />
      <p className="text-base font-bold text-codiq-text">{title}</p>
      {body ? (
        <p className="max-w-[320px] text-sm leading-6 text-codiq-text-muted">{body}</p>
      ) : null}
      {action}
    </div>
  );
}
