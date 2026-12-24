/**
 * Ideas study م-7 — a campaign page: one of the merchant's hand-picked collections on a page of
 * its own, `/store/:slug/collections/:id`, linked from the store menu when he switches it on.
 * The products are the collection rail's, in his order, through the same catalog route; a
 * collection he switched off answers 404 there, and the page says it has ended. Any other failure
 * is said as one, with another try (ق-483).
 */
import { useCallback, useEffect, useState } from "react";
import { Link, useLocation, useParams } from "wouter";
import { ArrowRight } from "lucide-react";
import { LoadMoreButton } from "@/components/LoadMoreButton";
import { ProductGrid } from "@/components/storefront/product-grid";
import { EmptyState, ErrorState, LoadingState } from "@/components/StorefrontStates";
import { Notice } from "@/components/ui/notice";
import { usePageName } from "@/hooks/usePageName";
import {
  errorMessage,
  StorefrontApiError,
  type StorefrontProduct,
  storefrontApi,
} from "@/lib/storefront-api";
import { t } from "@/i18n";

const PAGE_SIZE = 24;

const gone = (error: unknown) => error instanceof StorefrontApiError && error.status === 404;

function useCampaign(slug: string, collectionId: string) {
  const [title, setTitle] = useState<string | null>(null);
  const [products, setProducts] = useState<StorefrontProduct[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "gone" | "failed">("loading");
  const [loadingMore, setLoadingMore] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const page = useCallback(
    (after: string | null) =>
      storefrontApi.listProducts(slug, { collectionId, limit: PAGE_SIZE }, after),
    [slug, collectionId]
  );
  useEffect(() => {
    let live = true;
    setState("loading");
    setFailure(null);
    Promise.all([storefrontApi.collections(slug), page(null)])
      .then(([{ collections }, first]) => {
        if (!live) return;
        setTitle(collections.find((row) => row.id === collectionId)?.title ?? null);
        setProducts(first.products);
        setNextCursor(first.nextCursor);
        setState("ready");
      })
      .catch((error) => {
        if (!live) return;
        setFailure(errorMessage(error));
        setState(gone(error) ? "gone" : "failed");
      });
    return () => {
      live = false;
    };
  }, [slug, collectionId, page, attempt]);
  async function more(after: string) {
    setLoadingMore(true);
    setFailure(null);
    try {
      const next = await page(after);
      setProducts((shown) => [...shown, ...next.products]);
      setNextCursor(next.nextCursor);
    } catch (error) {
      setFailure(errorMessage(error));
    } finally {
      setLoadingMore(false);
    }
  }
  const retry = () => setAttempt((count) => count + 1);
  return { title, products, state, nextCursor, loadingMore, failure, more, retry };
}

export default function StorefrontCampaignPage() {
  const { storeSlug, id: collectionId } = useParams<{ storeSlug: string; id: string }>();
  const campaign = useCampaign(storeSlug, collectionId);
  const { title, products, state, failure } = campaign;
  const [, navigate] = useLocation();
  usePageName(title);
  const home = `/store/${storeSlug}`;
  if (state === "loading") return <LoadingState label={t("campaign.loading")} />;
  if (state === "failed") return <ErrorState message={failure ?? ""} retry={campaign.retry} />;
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
        <>
          <ProductGrid slug={storeSlug} products={products} />
          <Notice tone="danger">{failure}</Notice>
          <LoadMoreButton
            tone="storefront"
            cursor={campaign.nextCursor}
            busy={campaign.loadingMore}
            onLoad={(after) => void campaign.more(after)}
          />
        </>
      )}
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
