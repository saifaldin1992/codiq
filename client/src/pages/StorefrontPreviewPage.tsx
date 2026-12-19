/**
 * ق-281 — the page a preview link opens: an unpublished product in the store's own frame, so
 * whoever the merchant sent it to sees it as shoppers will — with a banner that says it is not
 * public yet, and no way to buy it. A dead link says so (410); a product published since sends
 * the visitor to its real page.
 */
import { useEffect, useState } from "react";
import { useLocation, useParams } from "wouter";
import { Eye } from "lucide-react";
import { ErrorState, LoadingState } from "@/components/StorefrontStates";
import { formatIqd, type ProductDetail } from "@/lib/storefront-api";
import { LOCALE } from "@/lib/locale";

type Preview = { preview: { expiresAt: string }; product: ProductDetail };
type State =
  { kind: "loading" } | { kind: "ready"; data: Preview } | { kind: "gone"; text: string };

const until = new Intl.DateTimeFormat(LOCALE, {
  weekday: "long",
  hour: "numeric",
  minute: "2-digit",
});

function usePreview(slug: string, token: string) {
  const [, navigate] = useLocation();
  const [state, setState] = useState<State>({ kind: "loading" });
  useEffect(() => {
    let alive = true;
    const url = `/api/store/${encodeURIComponent(slug)}/preview/${encodeURIComponent(token)}`;
    void fetch(url, { credentials: "same-origin" })
      .then(async (response) => {
        const payload = await response.json().catch(() => null);
        if (!alive) return;
        if (response.ok) return setState({ kind: "ready", data: payload as Preview });
        const error = payload?.error ?? {};
        if (error.code === "PRODUCT_ALREADY_PUBLISHED" && error.productId)
          return navigate(`/store/${slug}/products/${error.productId}`, { replace: true });
        setState({ kind: "gone", text: error.message ?? "رابط المعاينة غير صالح." });
      })
      .catch(() => alive && setState({ kind: "gone", text: "تعذّر الاتصال بالخادم." }));
    return () => {
      alive = false;
    };
  }, [slug, token, navigate]);
  return state;
}

type Size = "thumb" | "full";

function PreviewGallery(props: {
  product: ProductDetail;
  picture: (imageId: string, size: Size) => string;
}) {
  const { product, picture } = props;
  const [shown, setShown] = useState(0);
  return (
    <div className="space-y-3">
      <div className="grid aspect-square place-items-center overflow-hidden rounded-2xl bg-[var(--storefront-accent-soft)]">
        {product.images[shown] ? (
          <img
            loading="eager"
            src={picture(product.images[shown].id, "full")}
            alt={product.name}
            className="h-full w-full object-cover"
          />
        ) : null}
      </div>
      {product.images.length > 1 ? (
        <div className="flex gap-2">
          {product.images.map((image, index) => (
            <button key={image.id} type="button" onClick={() => setShown(index)}>
              <img
                loading="lazy"
                src={picture(image.id, "thumb")}
                alt=""
                className="h-16 w-16 rounded-xl object-cover"
              />
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}

export default function StorefrontPreviewPage() {
  const { storeSlug, token } = useParams<{ storeSlug: string; token: string }>();
  const state = usePreview(storeSlug, token);
  if (state.kind === "loading") return <LoadingState label="جارٍ فتح المعاينة…" />;
  if (state.kind === "gone") return <ErrorState message={state.text} />;
  const { product, preview } = state.data;
  const link = `/api/store/${encodeURIComponent(storeSlug)}/preview/${encodeURIComponent(token)}`;
  const picture = (imageId: string, size: Size) => `${link}/images/${imageId}?v=${size}`;
  const variants = product.variants ?? [];
  const price = variants.find((variant) => variant.isDefault)?.priceIqd ?? product.priceIqd;
  return (
    <div className="space-y-6">
      <p
        role="status"
        data-testid="preview-banner"
        className="flex items-start gap-2 rounded-2xl bg-codiq-warning-soft p-4 text-sm font-bold text-codiq-warning"
      >
        <Eye className="mt-0.5 h-4 w-4 shrink-0" />
        معاينة — هذا المنتج لم يُنشر بعد ولا يراه الزبائن. ينتهي هذا الرابط{" "}
        {until.format(new Date(preview.expiresAt))}.
      </p>
      <div className="grid gap-6 rounded-[26px] border border-[var(--storefront-border)] bg-[var(--storefront-surface)] p-5 sm:p-7 lg:grid-cols-2">
        <PreviewGallery product={product} picture={picture} />
        <div>
          <h1
            data-testid="preview-name"
            className="text-2xl font-black text-[var(--storefront-text)]"
          >
            {product.name}
          </h1>
          <p className="mt-4 text-3xl font-black tabular-nums text-[var(--storefront-accent)]">
            {formatIqd.format(price)} <span className="text-sm">د.ع</span>
          </p>
          {variants.length > 1 ? (
            <ul data-testid="preview-variants" className="mt-5 flex flex-wrap gap-2">
              {variants.map((variant) => (
                <li
                  key={variant.id}
                  className="rounded-xl border border-[var(--storefront-border)] px-3 py-2 text-sm text-[var(--storefront-text)]"
                >
                  {variant.name} · {formatIqd.format(variant.priceIqd)} د.ع
                </li>
              ))}
            </ul>
          ) : null}
          <p className="mt-5 whitespace-pre-wrap text-sm leading-8 text-[var(--storefront-muted)]">
            {product.description || "لا يوجد وصف إضافي لهذا المنتج."}
          </p>
          <p
            data-testid="preview-no-buy"
            className="mt-6 rounded-2xl bg-[var(--storefront-canvas)] p-4 text-center text-sm font-bold text-[var(--storefront-muted)]"
          >
            الشراء متاحٌ بعد أن ينشر المتجر هذا المنتج.
          </p>
        </div>
      </div>
    </div>
  );
}
