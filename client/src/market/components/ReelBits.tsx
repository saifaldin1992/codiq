/**
 * Reels, shoppable (Gini reference, 2026-12-08, ق-274): the product under a video goes into the
 * cart from the video itself; the posters name the product and its price; «الأكثر رواجاً الآن»
 * ranks by views; and a product's page shows its own videos.
 */
import { useEffect, useState, type FormEvent } from "react";
import { Link, useLocation, useSearch } from "wouter";
import { Clapperboard, Eye, LoaderCircle, Search, ShoppingBag, ShoppingCart } from "lucide-react";
import { useShopper } from "../market-shopper";
import { marketGet } from "../market-api";
import { cartWrite } from "../market-cart";
import { iqd, type MarketProductCard } from "../market-products";

export type MarketReel = {
  id: string;
  caption: string | null;
  videoUrl: string;
  posterUrl: string | null;
  store: { slug: string; name: string; logoUrl: string | null };
  product: MarketProductCard | null;
  views: number;
  likes: number;
  liked: boolean;
  publishedAt: string;
};

/**
 * Without options the product is added right here; with options (size, colour) the button takes
 * him to the page where he chooses.
 */
function useReelAdd(product: MarketProductCard) {
  const { shopper } = useShopper();
  const [, navigate] = useLocation();
  const [state, setState] = useState<"idle" | "adding" | "added">("idle");
  const [failure, setFailure] = useState<string | null>(null);
  const direct = !product.hasOptions && product.isAvailable;

  async function add() {
    if (!direct) {
      navigate(`/p/${product.id}`);
      return;
    }
    if (!shopper) {
      navigate("/account");
      return;
    }
    setState("adding");
    setFailure(null);
    try {
      await cartWrite("/api/market/cart/items", {
        method: "POST",
        body: JSON.stringify({ productId: product.id, quantity: 1 }),
      });
      setState("added");
    } catch (error) {
      setFailure((error as Error).message);
      setState("idle");
    }
  }
  return { state, failure, direct, add };
}

/** The product under the video: its price, and the cart one tap away. */
export function ReelProductCard({ product }: { product: MarketProductCard }) {
  const { state, failure, direct, add } = useReelAdd(product);
  return (
    <div className="space-y-1 rounded-2xl bg-[var(--codiq-surface)] p-2 text-[var(--codiq-text)]">
      <div className="flex items-center gap-3">
        <Link
          href={`/p/${product.id}`}
          className="flex min-w-0 flex-1 items-center gap-3"
          data-testid="market-reel-product"
        >
          {product.imageUrl ? (
            <img src={product.imageUrl} alt="" className="h-12 w-12 rounded-xl object-cover" />
          ) : (
            <ShoppingBag className="h-8 w-8 text-[var(--codiq-accent)]" />
          )}
          <span className="min-w-0 flex-1">
            <span className="block truncate text-xs font-bold">{product.name}</span>
            <span className="text-sm font-black text-[var(--codiq-accent)]">
              {iqd(product.priceIqd)}
            </span>
            {product.compareAtPriceIqd && product.compareAtPriceIqd > product.priceIqd ? (
              <span className="mr-1 text-[11px] text-[var(--codiq-text-muted)] line-through">
                {iqd(product.compareAtPriceIqd)}
              </span>
            ) : null}
          </span>
        </Link>
        <button
          type="button"
          onClick={() => void add()}
          disabled={state === "adding" || !product.isAvailable}
          className="flex shrink-0 items-center gap-1 rounded-full bg-[var(--codiq-accent)] px-3 py-1.5 text-xs font-bold text-[var(--codiq-surface)] disabled:opacity-60"
          data-testid="market-reel-add"
        >
          {state === "adding" ? (
            <LoaderCircle className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <ShoppingCart className="h-3.5 w-3.5" />
          )}
          {!product.isAvailable ? "نفد" : direct ? "أضف إلى السلة" : "اختر"}
        </button>
      </div>
      {state === "added" ? (
        <p role="status" className="text-xs font-semibold" data-testid="market-reel-added">
          أُضيف إلى السلة ·{" "}
          <Link href="/cart" className="font-bold text-[var(--codiq-accent)]">
            افتح السلة
          </Link>
        </p>
      ) : null}
      {failure ? (
        <p role="alert" className="text-xs font-semibold text-[var(--codiq-danger)]">
          {failure}
        </p>
      ) : null}
    </div>
  );
}

function ShelfCard({ reel, rank }: { reel: MarketReel; rank?: number }) {
  return (
    <Link
      href={`/reels/${reel.id}`}
      className="relative h-56 w-32 shrink-0 overflow-hidden rounded-2xl bg-[var(--codiq-text)]"
      data-testid="market-reels-shelf-item"
    >
      {reel.posterUrl ? (
        <img
          src={`/api/market/reels/${encodeURIComponent(reel.id)}/poster`}
          alt={reel.caption ?? ""}
          className="h-full w-full object-cover"
          loading="lazy"
        />
      ) : (
        <Clapperboard className="m-auto mt-16 h-8 w-8 text-[var(--codiq-surface)]" />
      )}
      {rank ? (
        <span className="absolute right-1.5 top-1.5 rounded-full bg-[var(--codiq-accent)] px-2 py-0.5 text-[11px] font-black text-[var(--codiq-surface)]">
          #{rank}
        </span>
      ) : null}
      <span className="absolute left-1.5 top-1.5 flex items-center gap-1 rounded-full bg-[var(--codiq-text)]/70 px-2 py-0.5 text-[10px] font-bold text-[var(--codiq-surface)]">
        <Eye className="h-3 w-3" />
        {reel.views}
      </span>
      <span className="absolute inset-x-0 bottom-0 space-y-0.5 bg-gradient-to-t from-[var(--codiq-text)] to-transparent p-1.5 pt-6 text-[var(--codiq-surface)]">
        <span className="flex items-center gap-1 text-[10px] font-bold">
          {reel.store.logoUrl ? (
            <img src={reel.store.logoUrl} alt="" className="h-4 w-4 rounded-full object-cover" />
          ) : null}
          <span className="truncate">{reel.store.name}</span>
        </span>
        {reel.product ? (
          <>
            <span className="block truncate text-[11px] font-bold">{reel.product.name}</span>
            <span className="block text-xs font-black">{iqd(reel.product.priceIqd)}</span>
          </>
        ) : null}
      </span>
    </Link>
  );
}

/**
 * A row of posters: «ريلز» on the front page, «ريلز المتجر» on a store page, the product's own on
 * its page, or «الأكثر رواجاً الآن» (ranked) on the reels page.
 */
export function ReelsShelf({
  storeSlug,
  productId,
  trending = false,
  title,
  testId = "market-reels-shelf",
}: {
  storeSlug?: string;
  productId?: string;
  trending?: boolean;
  title: string;
  testId?: string;
}) {
  const [reels, setReels] = useState<MarketReel[] | null>(null);
  const query = new URLSearchParams({ limit: trending ? "6" : "8" });
  if (storeSlug) query.set("store", storeSlug);
  if (productId) query.set("product", productId);
  if (trending) query.set("sort", "views");
  const url = `/api/market/reels?${query.toString()}`;
  useEffect(() => {
    void marketGet<{ reels: MarketReel[] }>(url)
      .then((body) => setReels(body.reels))
      .catch(() => setReels([]));
  }, [url]);
  if (!reels?.length) return null;
  const all = storeSlug ? `/reels?store=${encodeURIComponent(storeSlug)}` : "/reels";
  return (
    <section className="space-y-2" data-testid={testId}>
      <div className="flex items-center justify-between">
        <h2 className="text-base font-black text-[var(--codiq-text)]">{title}</h2>
        {trending ? null : (
          <Link href={all} className="text-xs font-bold text-[var(--codiq-accent)]">
            الكل
          </Link>
        )}
      </div>
      <div className="flex gap-2 overflow-x-auto pb-1">
        {reels.map((reel, index) => (
          <ShelfCard key={reel.id} reel={reel} rank={trending ? index + 1 : undefined} />
        ))}
      </div>
    </section>
  );
}

/** «ابحث في الريلز»: words in the caption, the product's name or the store's. */
export function ReelsSearch() {
  const [, navigate] = useLocation();
  const params = new URLSearchParams(useSearch());
  const [words, setWords] = useState(params.get("q") ?? "");
  function submit(event: FormEvent) {
    event.preventDefault();
    const next = new URLSearchParams(params);
    if (words.trim()) next.set("q", words.trim());
    else next.delete("q");
    navigate(`/reels${next.toString() ? `?${next.toString()}` : ""}`);
  }
  return (
    <form onSubmit={submit} className="relative" role="search">
      <Search className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--codiq-text-muted)]" />
      <input
        type="search"
        value={words}
        onChange={(event) => setWords(event.target.value)}
        placeholder="ابحث في الريلز: منتج، متجر…"
        aria-label="ابحث في الريلز"
        maxLength={80}
        className="w-full rounded-2xl border border-[var(--codiq-border)] bg-[var(--codiq-surface)] py-2.5 pl-3 pr-9 text-sm"
        data-testid="market-reels-search"
      />
    </form>
  );
}
