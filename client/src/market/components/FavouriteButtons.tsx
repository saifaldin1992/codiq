/**
 * Marketplace M7: the heart on a product and «متابعة» on a store. Signed-out taps go to sign-in.
 */
import { useState } from "react";
import { useLocation } from "wouter";
import { Heart, UserCheck, UserPlus } from "lucide-react";
import { shopperOrSignIn } from "../market-shopper";
import { MessageStoreButton } from "../pages/MarketMessagesPages";
import {
  toggleFavourite,
  toggleFollow,
  useIsFavourite,
  useIsFollowing,
} from "../market-favourites";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export function FavouriteHeart({
  productId,
  className = "",
}: {
  productId: string;
  className?: string;
}) {
  const [, navigate] = useLocation();
  const on = useIsFavourite(productId);
  return (
    <Button
      variant="outline"
      size="icon-xs"
      type="button"
      aria-pressed={on}
      aria-label={on ? "إزالة من المفضّلة" : "إضافة إلى المفضّلة"}
      onClick={async (event) => {
        event.preventDefault();
        event.stopPropagation();
        if (!(await shopperOrSignIn(navigate))) return;
        void toggleFavourite(productId, !on).catch(() => undefined);
      }}
      className={cn("border-0 bg-codiq-surface shadow-sm", className)}
      data-testid={`market-favourite-${productId}`}
    >
      <Heart
        className={`h-4 w-4 ${on ? "fill-codiq-danger text-codiq-danger" : "text-codiq-text-secondary"}`}
      />
    </Button>
  );
}

function FollowStoreButton({ storeSlug }: { storeSlug: string }) {
  const [, navigate] = useLocation();
  const on = useIsFollowing(storeSlug);
  const [busy, setBusy] = useState(false);
  return (
    <Button
      type="button"
      size="xs"
      variant={on ? "secondary" : "default"}
      aria-pressed={on}
      disabled={busy}
      onClick={async () => {
        setBusy(true);
        if (await shopperOrSignIn(navigate))
          await toggleFollow(storeSlug, !on).catch(() => undefined);
        setBusy(false);
      }}
      data-testid="market-store-follow"
    >
      {on ? <UserCheck className="h-3.5 w-3.5" /> : <UserPlus className="h-3.5 w-3.5" />}{" "}
      {on ? "تتابعه" : "متابعة"}
    </Button>
  );
}

/** The store page's header: message the store, follow it. */
export function StoreHeaderActions({ storeSlug }: { storeSlug: string }) {
  return (
    <div className="flex shrink-0 items-center gap-2">
      <MessageStoreButton storeSlug={storeSlug} compact />
      <FollowStoreButton storeSlug={storeSlug} />
    </div>
  );
}
