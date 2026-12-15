/**
 * Ideas study م-7 — a campaign page: one of the merchant's hand-picked collections on a page of
 * its own, `/store/:slug/collections/:id`, linked from the store menu when he switches it on.
 * The products are the collection rail's, in his order, through the same catalog route; a
 * collection he switched off answers 404 there, and the page says it has ended.
 */
import { useCallback, useEffect, useState } from "react";
import { Link, useLocation, useParams } from "wouter";
import { ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ProductGrid } from "@/components/storefront/product-grid";
import { EmptyState, LoadingState } from "@/components/StorefrontStates";
import { type StorefrontProduct, storefrontApi } from "@/lib/storefront-api";
import { t } from "@/i18n";

const PAGE_SIZE = 24;

function useCampaign(slug: string, collectionId: string) {
  const [title, setTitle] = useState<string | null>(null);
  const [products, setProducts] = useState<StorefrontProduct[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "gone">("loading");
  const page = useCallback(
    (after: string | null) =>
      storefrontApi.listProducts(slug, { collectionId, limit: PAGE_SIZE }, after),
    [slug, collectionId]
  );
  useEffect(() => {
    let live = true;
    setState("loading");
    Promise.all([storefrontApi.collections(slug), page(null)])
      .then(([{ collections }, first]) => {
        if (!live) return;
        setTitle(collections.find((row) => row.id === collectionId)?.title ?? null);
        setProducts(first.products);
        setNextCursor(first.nextCursor);
        setState("ready");
      })
      .catch(() => live && setState("gone"));
    return () => {
      live = false;
    };
  }, [slug, collectionId, page]);
  const more = nextCursor
    ? () =>
        void page(nextCursor).then((next) => {
          setProducts((shown) => [...shown, ...next.products]);
          setNextCursor(next.nextCursor);
        })
    : null;
  return { title, products, state, more };
}

export default function StorefrontCampaignPage() {
  const { storeSlug, id: collectionId } = useParams<{ storeSlug: string; id: string }>();
  const { title, products, state, more } = useCampaign(storeSlug, collectionId);
  const [, navigate] = useLocation();
  const home = `/store/${storeSlug}`;
  if (state === "loading") return <LoadingState label={t("campaign.loading")} />;
  return (
    <section className="space-y-6" data-testid="campaign-page">
      <h1 className="text-2xl font-black tracking-tight text-[var(--storefront-text)] sm:text-3xl">
        {state === "gone" ? t("campaign.goneTitle") : (title ?? t("campaign.fallbackTitle"))}
      </h1>
      {state === "gone" || !products.length ? (
        <EmptyState
          title={t("campaign.emptyTitle")}
          detail={t("campaign.emptyDetail")}
          action={{ label: t("campaign.allProducts"), onClick: () => navigate(`${home}/products`) }}
        />
      ) : (
        <ProductGrid slug={storeSlug} products={products} />
      )}
      {more ? (
        <div className="flex justify-center">
          <Button type="button" variant="outline" className="rounded-xl" onClick={more}>
            {t("campaign.more")}
          </Button>
        </div>
      ) : null}
      <Link
        href={home}
        className="inline-flex items-center gap-1.5 text-sm font-bold text-[var(--storefront-accent)] hover:underline"
      >
        <ArrowRight className="h-4 w-4" />
        {t("campaign.home")}
      </Link>
    </section>
  );
}
