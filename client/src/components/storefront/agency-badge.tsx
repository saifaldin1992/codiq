/**
 * ق-538 — «وكيل معتمد», for one brand, by its name. A framed stamp, unlike the round «أصلي»: that
 * one is the merchant's word about a product, this one a paper the platform has seen.
 */
import { Stamp } from "lucide-react";
import type { AgencyBadge as Agency } from "@shared/storefront/brand-agency";
import { arAgencyBadge as words } from "@/i18n/ar-agency-badge";
import { dayForDisplay } from "@/lib/baghdad-time";
import { day } from "@/lib/locale";

export default function AgencyBadge({ brandName, endsOn }: Agency) {
  const date = day(dayForDisplay(endsOn));
  return (
    <p
      data-testid="agency-badge"
      className="my-2 inline-flex items-center gap-2 rounded-lg border-2 border-double border-codiq-highlight-strong bg-codiq-highlight-soft px-3 py-1.5 text-codiq-highlight-strong"
    >
      <Stamp className="h-5 w-5 shrink-0" aria-hidden />
      <span className="grid text-start leading-5">
        <b className="text-sm">{words.title.replace("{name}", brandName)}</b>
        <span className="text-xs">{words.until.replace("{date}", date)}</span>
      </span>
    </p>
  );
}
