/** ق-515 — whether the order's number was confirmed by a code, for the store that prepares it. */
import { Badge } from "@/components/ui/badge";
import { t } from "@/i18n";

export type NumberMark = "confirmed" | "unconfirmed" | "disputed";

const TONE = { confirmed: "success", unconfirmed: "warning", disputed: "danger" } as const;

export function NumberBadge({ mark }: { mark: NumberMark | null | undefined }) {
  if (!mark) return null;
  return (
    <Badge tone={TONE[mark]} data-testid={`order-number-${mark}`}>
      {t(`numberMark.${mark}`)}
    </Badge>
  );
}

/** On the order's page: the mark, and what to do about it. */
export function NumberHint({ mark }: { mark: NumberMark | null | undefined }) {
  if (!mark) return null;
  return (
    <p className="mt-2 flex flex-wrap items-center gap-2 text-sm text-codiq-text-secondary">
      <NumberBadge mark={mark} />
      {t(`numberMark.${mark}.hint`)}
    </p>
  );
}
