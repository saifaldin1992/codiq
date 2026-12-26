/** ق-386 — where the shopper is: home, all products, then the categories down to here. */
import { arStorefrontPieces as words } from "@/i18n/ar-storefront-pieces";
import type { ReactNode } from "react";
import { ChevronLeft } from "lucide-react";
import { Link } from "wouter";

const HERE = "font-bold text-[var(--storefront-text)]";
const LINK = "hover:text-[var(--storefront-accent)]";
const Next = () => <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />;

export function Crumbs(props: {
  storeSlug: string;
  categories: { id: string; name: string }[];
  /** The category this page is. */
  currentId?: string;
  /** The product this page is, after its categories. */
  here?: ReactNode;
}) {
  const store = `/store/${props.storeSlug}`;
  return (
    <nav
      aria-label={words.crumbs}
      className="flex flex-wrap items-center gap-1 text-xs text-[var(--storefront-muted)]"
    >
      <Link href={store} className={LINK}>{words.home}</Link>
      <Next />
      <Link href={`${store}/products`} className={LINK}>{words.products}</Link>
      {props.categories.map(({ id, name }) => (
        <span key={id} className="flex items-center gap-1">
          <Next />
          <Link
            href={`${store}/categories/${id}`}
            className={id === props.currentId ? HERE : LINK}
          >
            {name}
          </Link>
        </span>
      ))}
      {props.here ? (
        <>
          <Next />
          <span className={HERE}>{props.here}</span>
        </>
      ) : null}
    </nav>
  );
}
