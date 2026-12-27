/** The merchant's page in the market: its link, or (ق-545) that the market is not open yet. */
import { ExternalLink } from "lucide-react";
import { Notice } from "@/components/ui/notice";
import { t } from "@/i18n";
import type { Profile } from "./market-profile-types";

export function MarketPageLink({ status, marketPath }: Profile["listing"]) {
  if (status !== "listed" || !marketPath) return null;
  return (
    <a
      href={marketPath}
      target="_blank"
      rel="noopener noreferrer"
      className="inline-flex items-center gap-1 text-sm font-bold text-codiq-accent"
    >
      <ExternalLink className="h-4 w-4" /> {t("marketProfile.yourPage")}
    </a>
  );
}

export function MarketNotOpen({ marketPath }: Profile["listing"]) {
  if (marketPath) return null;
  return (
    <Notice tone="warning" testId="market-not-open">
      {t("marketProfile.notOpen")}
    </Notice>
  );
}
