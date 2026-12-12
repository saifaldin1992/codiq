/**
 * Ideas study م-5 — the promises the merchant picked («الدفع عند الاستلام»،
 * «توصيل لكلّ المحافظات» …), as one strip at the top of the storefront footer.
 * An empty list draws nothing.
 */
import { BadgeCheck, Banknote, RotateCcw, Truck, type LucideIcon } from "lucide-react";
import type { TrustBadge } from "@shared/storefront/trust-badges";
import { t } from "@/i18n";

const ICONS: Record<TrustBadge, LucideIcon> = {
  cod: Banknote,
  returns: RotateCcw,
  original: BadgeCheck,
  nationwide: Truck,
};

export function StorefrontTrustStrip({ badges }: { badges: TrustBadge[] | undefined }) {
  if (!badges?.length) return null;
  return (
    <ul
      aria-label={t("storefront.trust.strip")}
      data-testid="storefront-trust-strip"
      className="mx-auto flex max-w-7xl flex-wrap justify-center gap-x-8 gap-y-3 border-b border-[var(--storefront-border)] px-4 py-5 sm:px-6"
    >
      {badges.map((badge) => {
        const Icon = ICONS[badge];
        return (
          <li
            key={badge}
            className="flex items-center gap-2 text-sm font-bold text-[var(--storefront-text)]"
          >
            <Icon className="h-5 w-5 text-[var(--storefront-accent)]" aria-hidden />
            {t(`trustBadge.${badge}`)}
          </li>
        );
      })}
    </ul>
  );
}
