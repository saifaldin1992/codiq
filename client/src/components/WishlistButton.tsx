/**
 * CD-2 — the ♥ on a product page.
 *
 * Saving and asking-to-be-paged are separate acts, so this button only SAVES.
 * The restock alert is offered on the wishlist page, where the shopper can see
 * what he is agreeing to; a heart that also signed him up for mail would be a
 * consent nobody gave.
 *
 * It reflects real state rather than guessing: the current wishlist is read on
 * mount, so a product already saved shows as saved instead of inviting him to
 * save it twice.
 *
 * ق-483: a guest sees it too. His tap takes him to sign in and back to this product. A tap that
 * was not saved says so under the heart.
 */
import { useEffect, useState } from "react";
import { Heart, LoaderCircle } from "lucide-react";
import { useLocation } from "wouter";
import { Button } from "@/components/ui/button";
import { arWishlistButton as words } from "@/i18n/ar-wishlist-button";
import { errorMessage, storefrontApi } from "@/lib/storefront-api";
import { isSaved, signInFor } from "@/lib/wishlist";

type Props = { slug: string; variantId: string | null; inStock: boolean; signedIn: boolean };

/** Whether it is saved, and the tap that changes it. */
function useSaved(slug: string, variantId: string | null, signedIn: boolean) {
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  useEffect(() => {
    setSaved(false);
    setFailure(null);
    if (!signedIn || !variantId) return;
    let alive = true;
    isSaved(slug, variantId).then(
      (found) => alive && setSaved(found),
      () => undefined // a wishlist that failed to load must not block buying
    );
    return () => {
      alive = false;
    };
  }, [slug, variantId, signedIn]);

  async function toggle(id: string) {
    setBusy(true);
    setFailure(null);
    try {
      if (saved) await storefrontApi.removeFromWishlist(slug, id);
      else await storefrontApi.addToWishlist(slug, { variantId: id });
      setSaved(!saved);
    } catch (error) {
      setFailure(errorMessage(error) || words.failed);
    } finally {
      setBusy(false);
    }
  }
  return { saved, busy, failure, toggle };
}

export function WishlistButton({ slug, variantId, inStock, signedIn }: Props) {
  const { saved, busy, failure, toggle } = useSaved(slug, variantId, signedIn);
  const [here, navigate] = useLocation();
  if (!variantId) return null;
  const label = saved ? words.remove : words.save;
  return (
    <>
      <Button
        type="button"
        variant="outline"
        disabled={busy}
        data-testid="wishlist-button"
        onClick={() => (signedIn ? void toggle(variantId) : navigate(signInFor(slug, here)))}
        aria-pressed={saved}
        aria-label={signedIn ? label : words.signIn}
        title={inStock ? undefined : words.later}
      >
        {busy ? (
          <LoaderCircle className="h-4 w-4 animate-spin" />
        ) : (
          <Heart
            className={`h-4 w-4 ${saved ? "fill-codiq-favourite text-codiq-favourite" : ""}`}
          />
        )}
      </Button>
      {failure ? (
        <p role="alert" className="w-full text-xs font-semibold text-codiq-danger">
          {failure}
        </p>
      ) : null}
    </>
  );
}
