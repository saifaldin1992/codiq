/** ق-546 — under a searched list that stops before all it matched: say so, and what to do. */
import { t } from "@/i18n";

export function SearchCapped({ on }: { on: boolean }) {
  return on ? (
    <p className="text-center text-xs text-codiq-text-muted" data-testid="search-capped">
      {t("list.searchCapped")}
    </p>
  ) : null;
}
