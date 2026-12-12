/** Ideas study س-4 — the stores directory's way into «متاجر أتابعها», for a signed-in shopper. */
import { Heart } from "lucide-react";
import { Link } from "wouter";
import { useShopper } from "../market-shopper";
import { t } from "@/i18n";

export function FollowedStoresTile() {
  const { shopper } = useShopper();
  if (!shopper) return null;
  return (
    <Link
      href="/favourites?tab=stores"
      className="col-span-2 flex items-center gap-2 rounded-[20px] bg-codiq-surface p-3 text-sm font-bold text-codiq-text shadow-sm"
      data-testid="market-stores-followed"
    >
      <Heart className="h-5 w-5 text-codiq-accent" /> {t("market.followedStores")}
    </Link>
  );
}
