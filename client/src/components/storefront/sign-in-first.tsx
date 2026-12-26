/** ق-386 — a page of the shopper's own (his wishlist, his returns) before he has signed in. */
import { arStorefrontPieces as words } from "@/i18n/ar-storefront-pieces";
import { Link, useLocation } from "wouter";
import { signInFor } from "@/lib/wishlist";

export function SignInFirst(props: { storeSlug: string; title: string; why: string }) {
  const [here] = useLocation();
  return (
    <section className="space-y-3">
      <h1 className="text-lg font-black text-[var(--storefront-text)]">{props.title}</h1>
      <p className="rounded-2xl bg-[var(--storefront-surface)] px-4 py-5 text-sm text-[var(--storefront-muted)]">
        {props.why}{" "}
        <Link
          href={signInFor(props.storeSlug, here)}
          className="font-bold text-[var(--storefront-accent)] hover:underline"
        >
          {words.signIn}
        </Link>
      </p>
    </section>
  );
}
